"use client";

import {
  FULFILMENT_STATUSES, ORDER_STATUSES, PAYMENT_STATUSES, adminOrderListQuerySchema,
  type AdminOrderExportQuery, type AdminOrderList,
} from "@jewellery/contracts";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { downloadAdminOrdersCsv, listAdminOrders } from "../../lib/admin-api-client";

const label = (value: string) => value.replaceAll("_", " ");
const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

export function OrderListPage() {
  const router = useRouter();
  const search = useSearchParams();
  const query = useMemo(() => adminOrderListQuerySchema.parse({
    fulfilmentStatus: search.get("fulfilmentStatus") ?? undefined,
    orderStatus: search.get("orderStatus") ?? undefined,
    page: search.get("page") ?? undefined, pageSize: "20",
    paymentStatus: search.get("paymentStatus") ?? undefined, q: search.get("q") ?? undefined,
  }), [search]);
  const [data, setData] = useState<AdminOrderList>();
  const [error, setError] = useState<string>();
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    listAdminOrders(query).then((value) => { if (active) { setData(value); setError(undefined); } })
      .catch((caught: unknown) => { if (active) setError(caught instanceof Error ? caught.message : "Orders could not be loaded."); });
    return () => { active = false; };
  }, [query]);

  function parameters(page?: number): URLSearchParams {
    const value = new URLSearchParams(page === undefined ? {} : { page: String(page) });
    if (query.q !== undefined) value.set("q", query.q);
    if (query.orderStatus !== undefined) value.set("orderStatus", query.orderStatus);
    if (query.paymentStatus !== undefined) value.set("paymentStatus", query.paymentStatus);
    if (query.fulfilmentStatus !== undefined) value.set("fulfilmentStatus", query.fulfilmentStatus);
    return value;
  }
  function submit(formData: FormData) {
    const value = new URLSearchParams();
    for (const key of ["q", "orderStatus", "paymentStatus", "fulfilmentStatus"] as const) {
      const field = String(formData.get(key) ?? "").trim();
      if (field !== "") value.set(key, field);
    }
    router.push(`/orders?${value.toString()}`);
  }
  async function exportCsv() {
    const exportQuery: AdminOrderExportQuery = {
      ...(query.q === undefined ? {} : { q: query.q }),
      ...(query.orderStatus === undefined ? {} : { orderStatus: query.orderStatus }),
      ...(query.paymentStatus === undefined ? {} : { paymentStatus: query.paymentStatus }),
      ...(query.fulfilmentStatus === undefined ? {} : { fulfilmentStatus: query.fulfilmentStatus }),
    };
    setExporting(true); setError(undefined);
    try {
      const result = await downloadAdminOrdersCsv(exportQuery);
      const url = URL.createObjectURL(result.blob); const anchor = document.createElement("a");
      anchor.href = url; anchor.download = result.filename; anchor.click(); URL.revokeObjectURL(url);
    } catch (caught: unknown) { setError(caught instanceof Error ? caught.message : "Orders could not be exported."); }
    finally { setExporting(false); }
  }

  return <main className="catalogue-page orders-page">
    <header className="catalogue-title"><div><p className="eyebrow">Order operations</p><h1>Orders</h1><p>Search customers, manage fulfilment and review trusted order snapshots.</p></div>
      <button className="primary-action" disabled={exporting} onClick={exportCsv} type="button">{exporting ? "Preparing…" : "Export CSV"}</button></header>
    <form action={submit} className="catalogue-filters order-filters">
      <label>Search<input defaultValue={query.q ?? ""} name="q" placeholder="Order, customer, email or phone" /></label>
      <label>Order<select defaultValue={query.orderStatus ?? ""} name="orderStatus"><option value="">All</option>{ORDER_STATUSES.map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></label>
      <label>Payment<select defaultValue={query.paymentStatus ?? ""} name="paymentStatus"><option value="">All</option>{PAYMENT_STATUSES.map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></label>
      <label>Fulfilment<select defaultValue={query.fulfilmentStatus ?? ""} name="fulfilmentStatus"><option value="">All</option>{FULFILMENT_STATUSES.map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></label>
      <button type="submit">Apply</button>
    </form>
    {error !== undefined ? <section className="catalogue-error" role="alert"><h2>Orders are unavailable</h2><p>{error}</p><button onClick={() => location.reload()} type="button">Try again</button></section>
      : data === undefined ? <div aria-busy="true" className="catalogue-loading">Loading orders…</div>
      : data.items.length === 0 ? <section className="catalogue-empty"><h2>No orders found</h2><p>Adjust the search or status filters.</p></section>
      : <><div className="catalogue-table-wrap"><table><thead><tr><th>Order</th><th>Customer</th><th>Amount</th><th>Order</th><th>Payment</th><th>Fulfilment</th><th /></tr></thead><tbody>
        {data.items.map((order) => <tr key={order.orderId}><td><strong>{order.orderNumber}</strong><small>{new Date(order.createdAt).toLocaleString()} · {order.itemCount} item{order.itemCount === 1 ? "" : "s"}</small></td><td><strong>{order.customerName}</strong><small>{order.customerEmail}</small></td><td><strong>{money(order.totalPaise)}</strong></td><td><span className={`status-pill status-${order.orderStatus}`}>{label(order.orderStatus)}</span></td><td><span className={`status-pill status-${order.paymentStatus}`}>{label(order.paymentStatus)}</span></td><td><span className={`status-pill status-${order.fulfilmentStatus}`}>{label(order.fulfilmentStatus)}</span></td><td><Link href={`/orders/${order.orderId}`}>Open</Link></td></tr>)}
      </tbody></table></div><nav aria-label="Order pagination" className="catalogue-pagination"><button disabled={data.pagination.page <= 1} onClick={() => router.push(`/orders?${parameters(data.pagination.page - 1).toString()}`)} type="button">Previous</button><span>Page {data.pagination.page} of {Math.max(1, data.pagination.totalPages)}</span><button disabled={data.pagination.page >= data.pagination.totalPages} onClick={() => router.push(`/orders?${parameters(data.pagination.page + 1).toString()}`)} type="button">Next</button></nav></>}
  </main>;
}
