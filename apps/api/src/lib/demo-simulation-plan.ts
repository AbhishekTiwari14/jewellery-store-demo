import { createHash } from "node:crypto";

import { ANALYTICS_EVENT_NAMES, type AnalyticsEventName, type AnalyticsProperties } from "@jewellery/analytics";
import type { DemoScenario, DemoSimulationCounts } from "@jewellery/contracts";

export type DemoCatalogueVariant = Readonly<{
  colour: string;
  finish: string;
  imageUrl: string | null;
  inventoryItemId: string;
  material: string;
  pricePaise: number;
  productId: string;
  productName: string;
  productSlug: string;
  size: string | null;
  sku: string;
  title: string;
  variantId: string;
}>;

export type PlannedEvent = Readonly<{ anonymousId: string; name: AnalyticsEventName; occurredAt: Date; properties: AnalyticsProperties; sessionId: string; source: "client" | "server"; sourceKey: string }>;
export type PlannedCustomer = Readonly<{ email: string; firstOrderAt: Date; id: string; lastOrderAt: Date; lifetimeValuePaise: number; name: string; orderCount: number; phone: string }>;
export type PlannedCart = Readonly<{ cartId: string; id: string; items: readonly Readonly<{ productId: string; quantity: number; variantId: string }>[]; occurredAt: Date; status: "abandoned" | "converted" }>;
export type PlannedOrder = Readonly<{ customerId: string; email: string; id: string; item: DemoCatalogueVariant; occurredAt: Date; orderNumber: string; paymentStatus: "failed" | "paid" | "refunded"; status: "cancelled" | "confirmed" | "refunded"; totalPaise: number }>;
export type DemoSimulationPlan = Readonly<{ carts: readonly PlannedCart[]; checksum: string; counts: DemoSimulationCounts; customers: readonly PlannedCustomer[]; events: readonly PlannedEvent[]; orders: readonly PlannedOrder[] }>;

const profiles: Readonly<Record<DemoScenario, Readonly<{ carts: number; checkouts: number; failures: number; purchases: number; refunds: number; repeatEvery: number; views: number; visitors: number }>>> = {
  checkout_problem: { carts: 15, checkouts: 12, failures: 8, purchases: 3, refunds: 0, repeatEvery: 5, views: 42, visitors: 26 },
  growth_opportunity: { carts: 15, checkouts: 8, failures: 1, purchases: 5, refunds: 0, repeatEvery: 3, views: 65, visitors: 38 },
  healthy_store: { carts: 10, checkouts: 7, failures: 1, purchases: 5, refunds: 0, repeatEvery: 3, views: 35, visitors: 24 },
  inventory_risk: { carts: 11, checkouts: 8, failures: 1, purchases: 6, refunds: 1, repeatEvery: 4, views: 30, visitors: 20 },
};

function hash(value: string): string { return createHash("sha256").update(value).digest("hex"); }
function objectId(value: string): string { return hash(value).slice(0, 24); }
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value !== null && typeof value === "object") return `{${Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right)).map(([key, entry]) => `${JSON.stringify(key)}:${stableStringify(entry)}`).join(",")}}`;
  return JSON.stringify(value);
}

function deterministicTime(from: string, to: string, index: number, total: number, salt: string): Date {
  const start = new Date(`${from}T08:00:00.000Z`).getTime();
  const end = new Date(`${to}T20:00:00.000Z`).getTime();
  const offset = Number.parseInt(hash(`${salt}:${index}`).slice(0, 8), 16) / 0xffffffff;
  const position = (index + offset) / Math.max(total, 1);
  return new Date(Math.min(end, Math.floor(start + (end - start) * position)));
}

export function buildDemoSimulationPlan(input: Readonly<{ brandId: string; catalogue: readonly DemoCatalogueVariant[]; from: string; scenario: DemoScenario; seed: string; to: string }>): DemoSimulationPlan {
  if (input.catalogue.length === 0) throw new Error("A published catalogue variant is required for demo simulation.");
  const days = Math.floor((new Date(`${input.to}T00:00:00.000Z`).getTime() - new Date(`${input.from}T00:00:00.000Z`).getTime()) / 86_400_000) + 1;
  const profile = profiles[input.scenario];
  const counts: DemoSimulationCounts = {
    carts: profile.carts * days,
    checkouts: profile.checkouts * days,
    failures: profile.failures * days,
    purchases: profile.purchases * days,
    refunds: profile.refunds * days,
    repeatCustomers: Math.floor(Math.max(0, profile.purchases * days - 1) / profile.repeatEvery),
    views: profile.views * days,
    visitors: profile.visitors * days,
  };
  const fingerprint = hash(`${input.brandId}:${input.from}:${input.to}:${input.scenario}:${input.seed}`);
  const session = (index: number) => `demo_${fingerprint.slice(0, 16)}_${index}`;
  const visitorTime = (index: number) => deterministicTime(input.from, input.to, index, counts.visitors, `${fingerprint}:visitor`);
  const events: PlannedEvent[] = [];
  for (let index = 0; index < counts.visitors; index += 1) {
    events.push({ anonymousId: session(index), name: ANALYTICS_EVENT_NAMES.STORE_VIEWED, occurredAt: visitorTime(index), properties: { device: ["mobile", "desktop", "tablet"][index % 3] ?? "mobile", path: "/", source: ["direct", "instagram", "search", "email"][index % 4] ?? "direct" }, sessionId: session(index), source: "client", sourceKey: `demo:${fingerprint}:visitor:${index}` });
  }
  for (let index = 0; index < counts.views; index += 1) {
    const item = input.catalogue[index % input.catalogue.length] as DemoCatalogueVariant;
    const visitor = index % counts.visitors;
    events.push({ anonymousId: session(visitor), name: ANALYTICS_EVENT_NAMES.PRODUCT_VIEWED, occurredAt: visitorTime(visitor), properties: { productId: item.productId, slug: item.productSlug }, sessionId: session(visitor), source: "client", sourceKey: `demo:${fingerprint}:view:${index}` });
  }
  const carts: PlannedCart[] = [];
  for (let index = 0; index < counts.carts; index += 1) {
    const item = input.catalogue[index % input.catalogue.length] as DemoCatalogueVariant;
    const visitor = index % counts.visitors;
    const occurredAt = visitorTime(visitor);
    carts.push({ cartId: hash(`${fingerprint}:cart-token:${index}`).slice(0, 43), id: objectId(`${fingerprint}:cart:${index}`), items: [{ productId: item.productId, quantity: 1, variantId: item.variantId }], occurredAt, status: index < counts.checkouts ? "converted" : "abandoned" });
    events.push({ anonymousId: session(visitor), name: ANALYTICS_EVENT_NAMES.ADD_TO_CART, occurredAt, properties: { productId: item.productId, quantity: 1, variantId: item.variantId }, sessionId: session(visitor), source: "client", sourceKey: `demo:${fingerprint}:cart-event:${index}` });
  }
  for (let index = 0; index < counts.checkouts; index += 1) {
    const visitor = index % counts.visitors;
    events.push({ anonymousId: session(visitor), name: ANALYTICS_EVENT_NAMES.CHECKOUT_STARTED, occurredAt: visitorTime(visitor), properties: { itemCount: 1 }, sessionId: session(visitor), source: "client", sourceKey: `demo:${fingerprint}:checkout:${index}` });
  }
  const orderTotal = counts.purchases + counts.failures;
  const orders: PlannedOrder[] = [];
  const customerState = new Map<string, { email: string; firstOrderAt: Date; lastOrderAt: Date; lifetimeValuePaise: number; name: string; orderCount: number; phone: string }>();
  for (let index = 0; index < orderTotal; index += 1) {
    const successful = index < counts.purchases;
    const purchaseIndex = successful ? index : index - counts.purchases;
    const repeated = successful && index > 0 && index % profile.repeatEvery === 0;
    const customerIndex = repeated ? Math.max(0, index - 1) : index;
    const customerId = objectId(`${fingerprint}:customer:${customerIndex}`);
    const item = input.catalogue[index % input.catalogue.length] as DemoCatalogueVariant;
    const occurredAt = deterministicTime(input.from, input.to, index, orderTotal, `${fingerprint}:order`);
    const refunded = successful && purchaseIndex < counts.refunds;
    const email = `demo-${fingerprint.slice(0, 8)}-${customerIndex}@example.invalid`;
    orders.push({ customerId, email, id: objectId(`${fingerprint}:order:${index}`), item, occurredAt, orderNumber: `DEMO-${fingerprint.slice(0, 6).toUpperCase()}-${String(index + 1).padStart(5, "0")}`, paymentStatus: refunded ? "refunded" : successful ? "paid" : "failed", status: refunded ? "refunded" : successful ? "confirmed" : "cancelled", totalPaise: item.pricePaise });
    const existing = customerState.get(customerId);
    const paidValue = successful && !refunded ? item.pricePaise : 0;
    customerState.set(customerId, existing === undefined ? { email, firstOrderAt: occurredAt, lastOrderAt: occurredAt, lifetimeValuePaise: paidValue, name: `Demo Customer ${customerIndex + 1}`, orderCount: successful ? 1 : 0, phone: `90000${String(customerIndex).padStart(5, "0").slice(-5)}` } : { ...existing, lastOrderAt: occurredAt, lifetimeValuePaise: existing.lifetimeValuePaise + paidValue, orderCount: existing.orderCount + (successful ? 1 : 0) });
    const visitor = index % counts.visitors;
    events.push({ anonymousId: session(visitor), name: successful ? ANALYTICS_EVENT_NAMES.ORDER_COMPLETED : ANALYTICS_EVENT_NAMES.PAYMENT_FAILED, occurredAt, properties: { currency: "INR", discountPaise: 0, itemCount: 1, orderId: objectId(`${fingerprint}:order:${index}`), orderNumber: `DEMO-${fingerprint.slice(0, 6).toUpperCase()}-${String(index + 1).padStart(5, "0")}`, ...(successful ? {} : { paymentStatus: "failed" }), shippingPaise: 0, subtotalPaise: item.pricePaise, taxPaise: 0, totalPaise: item.pricePaise }, sessionId: session(visitor), source: "server", sourceKey: `demo:${fingerprint}:order-event:${index}` });
  }
  const customers: PlannedCustomer[] = [...customerState.entries()].map(([id, value]) => ({ id, ...value }));
  const semantic = { carts, counts, customers, events, orders };
  return { ...semantic, checksum: hash(stableStringify(semantic)) };
}
