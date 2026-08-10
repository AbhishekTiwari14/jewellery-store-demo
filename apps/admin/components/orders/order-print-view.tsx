"use client";

import type { AdminOrderDetail } from "@jewellery/contracts";
import Link from "next/link";
import { useEffect, useState } from "react";

import { getAdminOrder } from "../../lib/admin-api-client";

const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

export function OrderPrintView({ documentType, orderId }: Readonly<{ documentType: "invoice" | "packing-slip"; orderId: string }>) {
  const [order, setOrder] = useState<AdminOrderDetail>(); const [error, setError] = useState<string>();
  useEffect(() => { let active = true; getAdminOrder(orderId).then((value) => { if (active) setOrder(value); })
    .catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "Document could not be loaded."); });
    return () => { active = false; }; }, [orderId]);
  if (order === undefined && error === undefined) return <main aria-busy="true" className="print-document">Preparing document…</main>;
  if (order === undefined) return <main className="print-document"><h1>Document unavailable</h1><p>{error}</p></main>;
  const invoice = documentType === "invoice";
  return <main className="print-document"><div className="print-controls"><Link href={`/orders/${orderId}`}>Back to order</Link><button onClick={() => window.print()} type="button">Print</button></div>
    <header><div><p className="eyebrow">{invoice ? "Invoice" : "Packing slip"}</p><h1>{order.orderNumber}</h1></div><div><strong>{order.customer.name}</strong><span>{order.customer.email}</span><span>{order.customer.phone}</span></div></header>
    <section><h2>Deliver to</h2><address>{order.shippingAddress.recipientName}<br />{order.shippingAddress.line1}<br />{order.shippingAddress.line2 === null ? null : <>{order.shippingAddress.line2}<br /></>}{order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}<br />{order.shippingAddress.countryCode}</address></section>
    <table><thead><tr><th>Item</th><th>SKU</th><th>Quantity</th>{invoice ? <><th>Unit price</th><th>Total</th></> : null}</tr></thead><tbody>{order.items.map((item) => <tr key={item.inventoryItemId}><td>{item.productName}<small>{item.variantTitle}</small></td><td>{item.sku}</td><td>{item.quantity}</td>{invoice ? <><td>{money(item.unitPricePaise)}</td><td>{money(item.lineTotalPaise)}</td></> : null}</tr>)}</tbody></table>
    {invoice ? <dl className="order-totals"><div><dt>Subtotal</dt><dd>{money(order.subtotalPaise)}</dd></div><div><dt>Discount</dt><dd>−{money(order.discountPaise)}</dd></div><div><dt>Shipping</dt><dd>{money(order.shippingPaise)}</dd></div><div><dt>Tax</dt><dd>{money(order.taxPaise)}</dd></div><div><dt>Total</dt><dd>{money(order.totalPaise)}</dd></div></dl> : <p className="packing-note">Checked by: ____________________ &nbsp; Packed at: ____________________</p>}
    <footer>Generated from the immutable order snapshot. {invoice ? "Demo invoice — no real payment processing is performed by this store." : "Internal notes and prices are intentionally excluded."}</footer>
  </main>;
}
