"use client";

import {
  ADMIN_INVENTORY_STOCK_STATUSES,
  adminInventoryListQuerySchema,
  type AdminInventoryExportQuery,
  type AdminInventoryList,
} from "@jewellery/contracts";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import {
  downloadAdminInventoryCsv,
  listAdminInventory,
} from "../../lib/admin-api-client";

function statusLabel(status: string): string {
  return status.replaceAll("_", " ");
}

export function InventoryListPage() {
  const router = useRouter();
  const search = useSearchParams();
  const query = useMemo(() => adminInventoryListQuerySchema.parse({
    page: search.get("page") ?? undefined,
    pageSize: "20",
    q: search.get("q") ?? undefined,
    stockStatus: search.get("stockStatus") ?? undefined,
  }), [search]);
  const [data, setData] = useState<AdminInventoryList>();
  const [error, setError] = useState<string>();
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    listAdminInventory(query)
      .then((value) => {
        if (active) { setData(value); setError(undefined); }
      })
      .catch((caught: unknown) => {
        if (active) setError(caught instanceof Error ? caught.message : "Inventory could not be loaded.");
      });
    return () => { active = false; };
  }, [query]);

  function submit(formData: FormData) {
    const parameters = new URLSearchParams();
    const q = String(formData.get("q") ?? "").trim();
    const stockStatus = String(formData.get("stockStatus") ?? "");
    if (q !== "") parameters.set("q", q);
    if (stockStatus !== "") parameters.set("stockStatus", stockStatus);
    router.push(`/inventory?${parameters.toString()}`);
  }

  function pageUrl(page: number): string {
    const parameters = new URLSearchParams({ page: String(page) });
    if (query.q !== undefined) parameters.set("q", query.q);
    if (query.stockStatus !== undefined) parameters.set("stockStatus", query.stockStatus);
    return `/inventory?${parameters.toString()}`;
  }

  async function exportCsv() {
    const exportQuery: AdminInventoryExportQuery = {
      ...(query.q === undefined ? {} : { q: query.q }),
      ...(query.stockStatus === undefined ? {} : { stockStatus: query.stockStatus }),
    };
    setExporting(true);
    setError(undefined);
    try {
      const result = await downloadAdminInventoryCsv(exportQuery);
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = result.filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Inventory could not be exported.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <main className="catalogue-page inventory-page">
      <header className="catalogue-title">
        <div><p className="eyebrow">Inventory operations</p><h1>SKU stock</h1><p>Review trusted balances, reorder thresholds and immutable movement history.</p></div>
        <button className="primary-action" disabled={exporting} onClick={exportCsv} type="button">{exporting ? "Preparing..." : "Export CSV"}</button>
      </header>
      <form action={submit} className="catalogue-filters">
        <label>Search<input defaultValue={query.q ?? ""} name="q" placeholder="SKU, product or variant" /></label>
        <label>Stock status<select defaultValue={query.stockStatus ?? ""} name="stockStatus"><option value="">All stock</option>{ADMIN_INVENTORY_STOCK_STATUSES.map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}</select></label>
        <button type="submit">Apply</button>
      </form>
      {error !== undefined ? <section className="catalogue-error" role="alert"><h2>Inventory is unavailable</h2><p>{error}</p><button onClick={() => location.reload()} type="button">Try again</button></section> : data === undefined ? <div aria-busy="true" className="catalogue-loading">Loading inventory...</div> : data.items.length === 0 ? <section className="catalogue-empty"><h2>No SKUs found</h2><p>Adjust the search or stock filter.</p></section> : (
        <>
          <div className="catalogue-table-wrap"><table><thead><tr><th>SKU</th><th>On hand</th><th>Reserved</th><th>Available</th><th>Threshold</th><th>Status</th><th /></tr></thead><tbody>{data.items.map((item) => <tr key={item.inventoryItemId}><td><strong>{item.sku}</strong><small>{item.productName === null ? "Unlinked inventory" : `${item.productName} · ${item.variantTitle ?? "Variant"}`}</small></td><td>{item.onHand}</td><td>{item.reserved}</td><td><strong>{item.available}</strong></td><td>{item.lowStockThreshold}</td><td><span className={`status-pill status-${item.stockStatus}`}>{statusLabel(item.stockStatus)}</span></td><td><Link href={`/inventory/${item.inventoryItemId}`}>Manage</Link></td></tr>)}</tbody></table></div>
          <nav aria-label="Inventory pagination" className="catalogue-pagination"><button disabled={data.pagination.page <= 1} onClick={() => router.push(pageUrl(data.pagination.page - 1))} type="button">Previous</button><span>Page {data.pagination.page} of {Math.max(1, data.pagination.totalPages)}</span><button disabled={data.pagination.page >= data.pagination.totalPages} onClick={() => router.push(pageUrl(data.pagination.page + 1))} type="button">Next</button></nav>
        </>
      )}
    </main>
  );
}
