"use client";

import {
  formatInr,
  type AdminOverview,
} from "@jewellery/contracts";
import Link from "next/link";
import { useEffect, useState } from "react";

import { getAdminOverview } from "../lib/admin-api-client";
import { useAdminSession } from "./protected-admin-shell";

export type AdminOverviewLoader = () => Promise<AdminOverview>;

function StatusPill({ value }: Readonly<{ value: string }>) {
  return <span className={`status-pill status-${value}`}>{value.replaceAll("_", " ")}</span>;
}

function PermissionState({ subject }: Readonly<{ subject: string }>) {
  return (
    <div className="permission-state" role="status">
      <span aria-hidden="true">◇</span>
      <div>
        <strong>{subject} data is restricted</strong>
        <p>Your role does not include permission to view this operational data.</p>
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <main aria-busy="true" aria-label="Loading operational overview" className="dashboard dashboard-loading">
      <div className="skeleton skeleton-heading" />
      <div className="overview-cards">
        {[0, 1, 2, 3].map((key) => <div className="skeleton skeleton-card" key={key} />)}
      </div>
      <div className="skeleton skeleton-table" />
    </main>
  );
}

export function AdminOverviewDashboard({
  loadOverview = getAdminOverview,
}: Readonly<{ loadOverview?: AdminOverviewLoader }>) {
  const session = useAdminSession();
  const [overview, setOverview] = useState<AdminOverview>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadOverview()
      .then((value) => {
        if (active) setOverview(value);
      })
      .catch((caught: unknown) => {
        if (active) {
          setError(
            caught instanceof Error
              ? caught.message
              : "The overview could not be loaded.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [attempt, loadOverview]);

  function retry() {
    setOverview(undefined);
    setError(undefined);
    setAttempt((value) => value + 1);
  }

  if (overview === undefined && error === undefined) return <LoadingState />;

  if (overview === undefined) {
    return (
      <main className="dashboard dashboard-error">
        <p className="eyebrow">Operational overview</p>
        <h1>We could not prepare the dashboard.</h1>
        <p role="alert">{error}</p>
        <button onClick={retry} type="button">Try again</button>
      </main>
    );
  }

  const firstName = session.user.name.split(" ")[0] ?? session.user.name;

  return (
    <main className="dashboard">
      <header className="dashboard-title">
        <div>
          <p className="eyebrow">Operational overview</p>
          <h1>Good to see you, {firstName}.</h1>
          <p>Live order and inventory signals for {session.brand.name}.</p>
        </div>
        <p className="data-freshness">Updated {new Date(overview.generatedAt).toLocaleString()}</p>
      </header>

      <section aria-label="Operational summary" className="overview-cards">
        {overview.orders.access === "granted" ? (
          <>
            <article className="overview-card">
              <span>Total orders</span>
              <strong>{overview.orders.totalOrders}</strong>
              <p>All orders created through trusted checkout.</p>
            </article>
            <article className="overview-card">
              <span>Awaiting fulfilment</span>
              <strong>{overview.orders.awaitingFulfilment}</strong>
              <p>Paid orders not yet delivered or returned.</p>
            </article>
            <article className="overview-card">
              <span>Paid order value</span>
              <strong>{formatInr(overview.orders.paidOrderValuePaise)}</strong>
              <p>Trusted totals from orders with paid status.</p>
            </article>
          </>
        ) : (
          <article className="overview-card overview-card-wide"><PermissionState subject="Order" /></article>
        )}
        {overview.inventory.access === "granted" ? (
          <article className="overview-card overview-card-accent">
            <span>Low-stock variants</span>
            <strong>{overview.inventory.lowStockItems}</strong>
            <p>{overview.inventory.availableUnits} units available · {overview.inventory.reservedUnits} reserved</p>
          </article>
        ) : (
          <article className="overview-card"><PermissionState subject="Inventory" /></article>
        )}
      </section>

      <div className="overview-columns">
        <section aria-labelledby="recent-orders-title" className="data-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Orders</p>
              <h2 id="recent-orders-title">Recent orders</h2>
            </div>
            {overview.orders.access === "granted" ? <span>{overview.orders.paymentAttention} need payment attention</span> : null}
          </div>
          {overview.orders.access === "forbidden" ? (
            <PermissionState subject="Order" />
          ) : overview.orders.recentOrders.length === 0 ? (
            <div className="empty-state">
              <strong>No orders yet</strong>
              <p>Orders will appear here after a customer completes checkout.</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table>
                <thead><tr><th>Order</th><th>Customer</th><th>Payment</th><th>Fulfilment</th><th>Total</th></tr></thead>
                <tbody>
                  {overview.orders.recentOrders.map((order) => (
                    <tr key={order.orderNumber}>
                      <td><strong>{order.orderNumber}</strong><small>{new Date(order.createdAt).toLocaleDateString()} · {order.itemCount} item{order.itemCount === 1 ? "" : "s"}</small></td>
                      <td>{order.customerName}</td>
                      <td><StatusPill value={order.paymentStatus} /></td>
                      <td><StatusPill value={order.fulfilmentStatus} /></td>
                      <td>{formatInr(order.totalPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="inventory-alerts-title" className="data-panel inventory-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Inventory</p>
              <h2 id="inventory-alerts-title">Stock attention</h2>
            </div>
            {overview.inventory.access === "granted" ? <span>{overview.inventory.outOfStockItems} out of stock</span> : null}
          </div>
          {overview.inventory.access === "forbidden" ? (
            <PermissionState subject="Inventory" />
          ) : overview.inventory.alerts.length === 0 ? (
            <div className="empty-state"><strong>Stock levels look considered</strong><p>No variant is at or below its low-stock threshold.</p></div>
          ) : (
            <ul className="inventory-list">
              {overview.inventory.alerts.map((item) => (
                <li key={item.inventoryItemId}>
                  <div><strong>{item.productName ?? item.sku}</strong><span>{item.variantTitle ?? item.sku}</span></div>
                  <div className="stock-count"><strong>{item.available}</strong><span>available</span></div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="analytics-title" className="analytics-preview">
        <div className="panel-heading">
          <div><p className="eyebrow">Last 30 days</p><h2 id="analytics-title">Customer intelligence</h2></div>
          {overview.analytics.access === "granted" ? <Link href="/analytics">Open analytics</Link> : null}
        </div>
        {overview.analytics.access === "forbidden" ? <PermissionState subject="Analytics" /> : (
          <div className="analytics-grid">
            <article><span>Sessions</span><strong>{overview.analytics.sessions}</strong><p>Unique consented storefront sessions.</p></article>
            <article><span>Paid orders</span><strong>{overview.analytics.orders}</strong><p>Server-authoritative paid orders.</p></article>
            <article><span>Revenue</span><strong>{formatInr(overview.analytics.revenuePaise)}</strong><p>Trusted order totals in integer paise.</p></article>
            <article><span>Conversion</span><strong>{overview.analytics.conversionPercent.toFixed(2)}%</strong><p>Paid orders divided by consented sessions.</p></article>
          </div>
        )}
      </section>
    </main>
  );
}
