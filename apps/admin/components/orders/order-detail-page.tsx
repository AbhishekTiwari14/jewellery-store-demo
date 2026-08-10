"use client";

import { type AdminOrderDetail } from "@jewellery/contracts";
import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";

import {
  addAdminOrderNote, cancelAdminOrder, getAdminOrder, refundAdminOrder,
  transitionAdminOrder, transitionAdminOrderFulfilment,
} from "../../lib/admin-api-client";
import { useAdminSession } from "../protected-admin-shell";

const label = (value: string) => value.replaceAll("_", " ");
const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
const operationId = (prefix: string) => `${prefix}_${crypto.randomUUID().replaceAll("-", "_")}`;

export function OrderDetailPage({ orderId }: Readonly<{ orderId: string }>) {
  const session = useAdminSession();
  const canFulfil = session.permissions.includes("orders.fulfil");
  const canRefund = session.permissions.includes("orders.refund");
  const [order, setOrder] = useState<AdminOrderDetail>();
  const [error, setError] = useState<string>(); const [notice, setNotice] = useState<string>();
  const [demoReason, setDemoReason] = useState("");
  const [working, setWorking] = useState(false);

  useEffect(() => { let active = true; getAdminOrder(orderId).then((value) => { if (active) setOrder(value); })
    .catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "Order could not be loaded."); });
    return () => { active = false; }; }, [orderId]);

  async function action(run: () => Promise<{ changed: boolean; order: AdminOrderDetail }>, success: string) {
    setWorking(true); setError(undefined); setNotice(undefined);
    try { const result = await run(); setOrder(result.order); setNotice(result.changed ? success : "This operation was already applied."); }
    catch (caught: unknown) { setError(caught instanceof Error ? caught.message : "The order could not be updated."); }
    finally { setWorking(false); }
  }
  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const note = String(new FormData(form).get("note") ?? "").trim();
    if (note.length < 3) { setError("Internal notes must contain at least 3 characters."); return; }
    await action(() => addAdminOrderNote(orderId, { note, operationId: operationId("order_note") }), "Internal note added.");
    form.reset();
  }
  async function demoAction(kind: "cancel" | "refund") {
    const reason = demoReason.trim();
    if (reason.length < 3) { setError("A cancellation or refund reason of at least 3 characters is required."); return; }
    await action(() => kind === "cancel" ? cancelAdminOrder(orderId, { operationId: operationId("order_cancel"), reason })
      : refundAdminOrder(orderId, { operationId: operationId("order_refund"), reason }),
      kind === "cancel" ? "Order cancelled; eligible inventory was restored once." : "Demo refund recorded; eligible inventory was restored once.");
    setDemoReason("");
  }

  if (order === undefined && error === undefined) return <main aria-busy="true" className="catalogue-page">Loading order…</main>;
  if (order === undefined) return <main className="catalogue-page"><section className="catalogue-error" role="alert"><h1>Order unavailable</h1><p>{error}</p></section></main>;
  return <main className="catalogue-page order-detail-page">
    <header className="editor-title"><div><p className="eyebrow">Order operations</p><h1>{order.orderNumber}</h1><p>Placed {new Date(order.createdAt).toLocaleString()} · Trusted total {money(order.totalPaise)}</p></div><div className="editor-actions"><Link href="/orders">Back to orders</Link><Link href={`/orders/${orderId}/print?document=invoice`}>Invoice</Link><Link href={`/orders/${orderId}/print?document=packing-slip`}>Packing slip</Link></div></header>
    <div className="demo-operation-banner"><strong>Demonstration operations</strong><span>Cancellation and refund actions simulate commerce outcomes. No real payment is moved.</span></div>
    {error === undefined ? null : <p className="catalogue-form-error" role="alert">{error}</p>}{notice === undefined ? null : <p className="shell-notice order-notice" aria-live="polite">{notice}</p>}
    <section aria-label="Order statuses" className="order-status-grid"><article><span>Order</span><strong>{label(order.orderStatus)}</strong></article><article><span>Payment</span><strong>{label(order.paymentStatus)}</strong></article><article><span>Fulfilment</span><strong>{label(order.fulfilmentStatus)}</strong></article><article><span>Total</span><strong>{money(order.totalPaise)}</strong></article></section>
    <div className="order-detail-grid"><section className="editor-panel"><p className="eyebrow">Immutable snapshot</p><h2>Items</h2><div className="catalogue-table-wrap"><table><thead><tr><th>Product</th><th>Qty</th><th>Unit</th><th>Line total</th></tr></thead><tbody>{order.items.map((item) => <tr key={item.inventoryItemId}><td><strong>{item.productName}</strong><small>{item.variantTitle} · {item.sku}</small></td><td>{item.quantity}</td><td>{money(item.unitPricePaise)}</td><td>{money(item.lineTotalPaise)}</td></tr>)}</tbody></table></div><dl className="order-totals"><div><dt>Subtotal</dt><dd>{money(order.subtotalPaise)}</dd></div><div><dt>Discount</dt><dd>−{money(order.discountPaise)}</dd></div><div><dt>Shipping</dt><dd>{money(order.shippingPaise)}</dd></div><div><dt>Tax</dt><dd>{money(order.taxPaise)}</dd></div><div><dt>Total</dt><dd>{money(order.totalPaise)}</dd></div></dl></section>
      <aside className="order-side-stack"><section className="editor-panel"><p className="eyebrow">Customer</p><h2>{order.customer.name}</h2><p>{order.customer.email}<br />{order.customer.phone}</p><p>{order.shippingAddress.recipientName}<br />{order.shippingAddress.line1}{order.shippingAddress.line2 === null ? null : <><br />{order.shippingAddress.line2}</>}<br />{order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}<br />{order.shippingAddress.countryCode}</p></section>
      <section className="editor-panel order-actions"><p className="eyebrow">Controlled transitions</p><h2>Actions</h2>{canFulfil ? <><div><span>Fulfilment</span>{order.actions.fulfilmentTransitions.map((status) => <button disabled={working} key={status} onClick={() => action(() => transitionAdminOrderFulfilment(orderId, { operationId: operationId("order_fulfil"), reason: `Admin moved fulfilment to ${label(status)}`, status }), `Fulfilment moved to ${label(status)}.`)} type="button">Mark {label(status)}</button>)}</div><div><span>Return flow</span>{order.actions.orderTransitions.filter((status) => status === "return_requested" || status === "returned").map((status) => <button disabled={working} key={status} onClick={() => action(() => transitionAdminOrder(orderId, { operationId: operationId("order_status"), reason: `Admin moved order to ${label(status)}`, status }), `Order moved to ${label(status)}.`)} type="button">Mark {label(status)}</button>)}</div></> : <p>Your role has read-only order access.</p>}
        {canRefund && (order.actions.orderTransitions.includes("cancelled") || order.actions.orderTransitions.includes("refunded")) ? <div><label htmlFor="demo-action-reason">Demo cancellation / refund reason</label><textarea id="demo-action-reason" onChange={(event) => setDemoReason(event.target.value)} rows={3} value={demoReason} />{order.actions.orderTransitions.includes("cancelled") ? <button className="danger-action" disabled={working} onClick={() => demoAction("cancel")} type="button">Cancel order</button> : null}{order.actions.orderTransitions.includes("refunded") ? <button className="danger-action" disabled={working} onClick={() => demoAction("refund")} type="button">Record demo refund</button> : null}</div> : null}</section></aside></div>
    <section className="editor-panel order-timeline"><div className="catalogue-section-heading"><div><p className="eyebrow">Operational record</p><h2>Timeline & internal notes</h2></div></div>{canFulfil ? <form onSubmit={addNote}><label htmlFor="internal-note">Add internal note</label><textarea id="internal-note" minLength={3} name="note" required rows={3} /><button className="primary-action" disabled={working} type="submit">Add note</button></form> : null}<ol>{order.timeline.map((event) => <li key={event.eventId}><time dateTime={event.occurredAt}>{new Date(event.occurredAt).toLocaleString()}</time><div><strong>{label(event.eventType)}</strong><p>{event.message}</p><span>{event.actorName ?? "System"}{event.fromStatus === null ? "" : ` · ${label(event.fromStatus)} → ${label(event.toStatus ?? "")}`}</span></div></li>)}</ol></section>
  </main>;
}
