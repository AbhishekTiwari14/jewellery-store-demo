"use client";

import {
  INVENTORY_MOVEMENT_TYPES,
  adminInventoryAdjustmentBodySchema,
  adminInventoryMovementListQuerySchema,
  adminInventoryThresholdBodySchema,
  type AdminInventoryItem,
  type AdminInventoryMovementList,
  type InventoryMovementType,
} from "@jewellery/contracts";
import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";

import {
  adjustAdminInventory,
  getAdminInventoryItem,
  listAdminInventoryMovements,
  setAdminInventoryThreshold,
} from "../../lib/admin-api-client";
import { useAdminSession } from "../protected-admin-shell";

function operationId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replaceAll("-", "_")}`;
}

function label(value: string): string {
  return value.replaceAll("_", " ");
}

export function InventoryDetailPage({ inventoryItemId }: Readonly<{ inventoryItemId: string }>) {
  const session = useAdminSession();
  const canAdjust = session.permissions.includes("inventory.adjust");
  const [item, setItem] = useState<AdminInventoryItem>();
  const [movements, setMovements] = useState<AdminInventoryMovementList>();
  const [movementPage, setMovementPage] = useState(1);
  const [movementType, setMovementType] = useState<InventoryMovementType | "">("");
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let active = true;
    const query = adminInventoryMovementListQuerySchema.parse({
      page: String(movementPage),
      pageSize: "20",
      type: movementType === "" ? undefined : movementType,
    });
    Promise.all([
      getAdminInventoryItem(inventoryItemId),
      listAdminInventoryMovements(inventoryItemId, query),
    ]).then(([loadedItem, loadedMovements]) => {
      if (active) {
        setItem(loadedItem);
        setMovements(loadedMovements);
        setError(undefined);
      }
    }).catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : "Inventory item could not be loaded.");
    });
    return () => { active = false; };
  }, [inventoryItemId, movementPage, movementType]);

  async function refreshMovements() {
    const query = adminInventoryMovementListQuerySchema.parse({
      page: "1",
      pageSize: "20",
      type: movementType === "" ? undefined : movementType,
    });
    setMovementPage(1);
    setMovements(await listAdminInventoryMovements(inventoryItemId, query));
  }

  async function adjust(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const parsed = adminInventoryAdjustmentBodySchema.safeParse({
      delta: Number(values.get("delta")),
      operationId: operationId("admin_adjust"),
      reason: String(values.get("reason") ?? ""),
    });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Adjustment is invalid."); return; }
    setWorking(true); setError(undefined); setNotice(undefined);
    try {
      const result = await adjustAdminInventory(inventoryItemId, parsed.data);
      setItem(result.item);
      await refreshMovements();
      setNotice(result.changed ? "Stock adjustment recorded in the immutable ledger." : "This adjustment was already recorded.");
      form.reset();
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Stock could not be adjusted.");
    } finally {
      setWorking(false);
    }
  }

  async function updateThreshold(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const parsed = adminInventoryThresholdBodySchema.safeParse({
      lowStockThreshold: Number(values.get("lowStockThreshold")),
      operationId: operationId("admin_threshold"),
      reason: String(values.get("reason") ?? ""),
    });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Threshold is invalid."); return; }
    setWorking(true); setError(undefined); setNotice(undefined);
    try {
      const result = await setAdminInventoryThreshold(inventoryItemId, parsed.data);
      setItem(result.item);
      await refreshMovements();
      setNotice(result.changed ? "Low-stock threshold recorded in the immutable ledger." : "This threshold change was already recorded.");
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Threshold could not be changed.");
    } finally {
      setWorking(false);
    }
  }

  if (item === undefined && error === undefined) return <main aria-busy="true" className="catalogue-page">Loading inventory item...</main>;
  if (item === undefined) return <main className="catalogue-page"><section className="catalogue-error" role="alert"><h1>Inventory item unavailable</h1><p>{error}</p></section></main>;

  return (
    <main className="catalogue-page inventory-page">
      <header className="editor-title"><div><p className="eyebrow">Inventory operations</p><h1>{item.sku}</h1><p>{item.productName === null ? "Unlinked inventory item" : `${item.productName} · ${item.variantTitle ?? "Variant"}`}</p></div><div className="editor-actions"><Link href="/inventory">Back to inventory</Link>{item.productSlug === null ? null : <Link href={`/catalogue/products?${new URLSearchParams({ q: item.productSlug }).toString()}`}>Open product</Link>}</div></header>
      {error === undefined ? null : <p className="catalogue-form-error" role="alert">{error}</p>}
      {notice === undefined ? null : <p className="shell-notice inventory-notice" aria-live="polite">{notice}</p>}
      <section aria-label="Trusted inventory balances" className="inventory-balance-grid">
        <article><span>On hand</span><strong>{item.onHand}</strong></article>
        <article><span>Reserved</span><strong>{item.reserved}</strong></article>
        <article className="inventory-balance-accent"><span>Available</span><strong>{item.available}</strong></article>
        <article><span>Low-stock threshold</span><strong>{item.lowStockThreshold}</strong></article>
      </section>
      <p className="inventory-derived-note">Available stock is derived from on-hand minus reserved stock. Reserved stock cannot be edited here.</p>
      {canAdjust ? (
        <section className="inventory-action-grid">
          <form className="editor-panel inventory-action-form" onSubmit={adjust}><div><p className="eyebrow">Ledger adjustment</p><h2>Adjust on-hand stock</h2><p>Use a positive number for received or found stock and a negative number for loss or correction.</p></div><label>Quantity delta<input name="delta" required step="1" type="number" /></label><label>Reason<textarea name="reason" required minLength={3} rows={4} /></label><button className="primary-action" disabled={working} type="submit">Record adjustment</button></form>
          <form className="editor-panel inventory-action-form" onSubmit={updateThreshold}><div><p className="eyebrow">Reorder control</p><h2>Set low-stock threshold</h2><p>The SKU is low stock when available units are at or below this value.</p></div><label>Low-stock threshold<input defaultValue={item.lowStockThreshold} min="0" name="lowStockThreshold" required step="1" type="number" /></label><label>Reason<textarea name="reason" required minLength={3} rows={4} /></label><button className="primary-action" disabled={working} type="submit">Save threshold</button></form>
        </section>
      ) : <section className="permission-state inventory-permission"><span aria-hidden="true">◇</span><div><strong>Adjustments are restricted</strong><p>You can review balances and movement history, but your role cannot change inventory.</p></div></section>}
      <section className="editor-panel inventory-history">
        <div className="catalogue-section-heading"><div><p className="eyebrow">Immutable ledger</p><h2>Movement history</h2></div><label>Movement type<select value={movementType} onChange={(event) => { setMovementType(event.target.value as InventoryMovementType | ""); setMovementPage(1); }}><option value="">All movements</option>{INVENTORY_MOVEMENT_TYPES.map((type) => <option key={type} value={type}>{label(type)}</option>)}</select></label></div>
        {movements === undefined ? <div aria-busy="true" className="catalogue-loading">Loading movement history...</div> : movements.items.length === 0 ? <div className="catalogue-empty"><h3>No movements found</h3><p>This SKU has no movements matching the filter.</p></div> : <><div className="catalogue-table-wrap"><table><thead><tr><th>When</th><th>Type</th><th>Change</th><th>Balance after</th><th>Actor / reason</th></tr></thead><tbody>{movements.items.map((movement) => <tr key={movement.movementId}><td>{new Date(movement.occurredAt).toLocaleString()}</td><td><span className="status-pill">{label(movement.type)}</span></td><td><strong>{movement.onHandDelta > 0 ? "+" : ""}{movement.onHandDelta} on hand</strong><small>{movement.reservedDelta > 0 ? "+" : ""}{movement.reservedDelta} reserved{movement.lowStockThresholdAfter === null ? "" : ` · threshold ${movement.lowStockThresholdAfter}`}</small></td><td>{movement.onHandAfter} on hand<small>{movement.reservedAfter} reserved</small></td><td><strong>{movement.actorName ?? "System"}</strong><small>{movement.reason ?? movement.referenceId ?? "Automated inventory operation"}</small></td></tr>)}</tbody></table></div><nav aria-label="Movement pagination" className="catalogue-pagination"><button disabled={movements.pagination.page <= 1} onClick={() => setMovementPage((page) => page - 1)} type="button">Previous</button><span>Page {movements.pagination.page} of {Math.max(1, movements.pagination.totalPages)}</span><button disabled={movements.pagination.page >= movements.pagination.totalPages} onClick={() => setMovementPage((page) => page + 1)} type="button">Next</button></nav></>}
      </section>
    </main>
  );
}
