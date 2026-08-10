import { BUSINESS_INSIGHT_RULE_IDS, type InsightRuleId } from "@jewellery/contracts";

export { BUSINESS_INSIGHT_RULE_IDS };
export type BusinessInsightRuleId = InsightRuleId;
export type InsightPriority = "high" | "low" | "medium";
export type InsightConfidenceLevel = "high" | "low" | "medium";
export type InsightNumberUnit = "count" | "percent" | "units";

export type InsightPeriod = Readonly<{ from: string; to: string }>;
export type InsightSupportingNumber = Readonly<{
  key: string;
  label: string;
  unit: InsightNumberUnit;
  value: number;
}>;

export type BusinessInsight = Readonly<{
  comparisonPeriod: Readonly<{ current: InsightPeriod; previous: InsightPeriod }>;
  confidence: Readonly<{ basis: string; level: InsightConfidenceLevel; score: number }>;
  insightKey: string;
  observation: string;
  priority: InsightPriority;
  ruleId: BusinessInsightRuleId;
  subject: Readonly<{ id: string; label: string; type: "inventory" | "product" | "source" | "store" }>;
  suggestedExperiments: readonly string[];
  supportingNumbers: readonly InsightSupportingNumber[];
  title: string;
}>;

export type InsightMetricSignals = Readonly<{
  cartAdds: number;
  checkouts: number;
  conversionPercent: number;
  orders: number;
  productViews: number;
  sessions: number;
}>;
export type InsightOrderSignals = Readonly<{
  paymentAttempts: number;
  paymentFailures: number;
  refunds: number;
  settledOrders: number;
}>;
export type BusinessInsightInput = Readonly<{
  comparisonPeriod: BusinessInsight["comparisonPeriod"];
  current: InsightMetricSignals;
  inventory: readonly Readonly<{ available: number; id: string; label: string; productId: string; sku: string; threshold: number }>[];
  orders: Readonly<{ current: InsightOrderSignals; previous: InsightOrderSignals }>;
  previous: InsightMetricSignals;
  products: readonly Readonly<{ cartAdds: number; id: string; label: string; views: number }>[];
  sources: readonly Readonly<{ checkouts: number; id: string; label: string; sessions: number }>[];
}>;

const count = (key: string, label: string, value: number): InsightSupportingNumber => ({ key, label, unit: "count", value });
const units = (key: string, label: string, value: number): InsightSupportingNumber => ({ key, label, unit: "units", value });
const percent = (key: string, label: string, value: number): InsightSupportingNumber => ({ key, label, unit: "percent", value: Number(value.toFixed(2)) });
const rate = (numerator: number, denominator: number): number => denominator === 0 ? 0 : (numerator / denominator) * 100;
const confidence = (sample: number, highAt: number, basis: string): BusinessInsight["confidence"] => ({
  basis,
  level: sample >= highAt ? "high" : sample >= highAt / 2 ? "medium" : "low",
  score: Number(Math.min(0.99, 0.55 + (sample / highAt) * 0.35).toFixed(2)),
});

function storeSubject(): BusinessInsight["subject"] { return { id: "store", label: "Store", type: "store" }; }
function base(input: BusinessInsightInput) { return { comparisonPeriod: input.comparisonPeriod }; }

export function generateBusinessInsights(input: BusinessInsightInput): readonly BusinessInsight[] {
  const insights: BusinessInsight[] = [];
  const productById = new Map(input.products.map((product) => [product.id, product]));

  for (const product of input.products) {
    const cartRate = rate(product.cartAdds, product.views);
    if (product.views >= 30 && cartRate < 5) {
      insights.push({
        ...base(input), confidence: confidence(product.views, 100, `${product.views} product views underpin this rule.`),
        insightKey: `high_views_low_cart:${product.id}`,
        observation: `${product.label} attracts attention but rarely progresses to cart.`,
        priority: product.views >= 100 ? "high" : "medium", ruleId: "high_views_low_cart",
        subject: { id: product.id, label: product.label, type: "product" },
        suggestedExperiments: ["Test a clearer size, material and delivery proposition above the fold.", "Test a more prominent variant-aware add-to-cart action."],
        supportingNumbers: [count("views", "Product views", product.views), count("cart_adds", "Cart additions", product.cartAdds), percent("cart_rate", "View-to-cart rate", cartRate)],
        title: "High interest is not reaching cart",
      });
    }
  }

  const checkoutCompletion = rate(input.current.orders, input.current.checkouts);
  if (input.current.checkouts >= 10 && checkoutCompletion < 40) {
    insights.push({
      ...base(input), confidence: confidence(input.current.checkouts, 40, `${input.current.checkouts} checkout starts underpin this rule.`),
      insightKey: "checkout_drop_off:store", observation: "Checkout starts are not converting into paid orders at the expected rate.",
      priority: checkoutCompletion < 20 ? "high" : "medium", ruleId: "checkout_drop_off", subject: storeSubject(),
      suggestedExperiments: ["Test a shorter checkout form with clearer progress states.", "Test stronger delivery and no-charge demo reassurance beside payment."],
      supportingNumbers: [count("checkouts", "Checkout starts", input.current.checkouts), count("orders", "Paid orders", input.current.orders), percent("checkout_completion", "Checkout-to-order rate", checkoutCompletion)],
      title: "Checkout completion is weak",
    });
  }

  const failureRate = rate(input.orders.current.paymentFailures, input.orders.current.paymentAttempts);
  const previousFailureRate = rate(input.orders.previous.paymentFailures, input.orders.previous.paymentAttempts);
  if (input.orders.current.paymentAttempts >= 10 && failureRate >= 15) {
    insights.push({
      ...base(input), confidence: confidence(input.orders.current.paymentAttempts, 40, `${input.orders.current.paymentAttempts} server-authoritative payment attempts underpin this rule.`),
      insightKey: "payment_failures:store", observation: "A material share of trusted payment attempts ended in failure or cancellation.",
      priority: failureRate >= 25 ? "high" : "medium", ruleId: "payment_failures", subject: storeSubject(),
      suggestedExperiments: ["Review failures by provider outcome before changing checkout copy.", "Test clearer retry guidance that preserves the customer cart."],
      supportingNumbers: [count("payment_attempts", "Payment attempts", input.orders.current.paymentAttempts), count("payment_failures", "Failed or cancelled", input.orders.current.paymentFailures), percent("failure_rate", "Failure rate", failureRate), percent("previous_failure_rate", "Previous failure rate", previousFailureRate)],
      title: "Payment failures need attention",
    });
  }

  const inventoryByProduct = new Map<string, typeof input.inventory>();
  for (const item of input.inventory) {
    inventoryByProduct.set(item.productId, [...(inventoryByProduct.get(item.productId) ?? []), item]);
    const product = productById.get(item.productId);
    if (item.available > 0 && item.available <= item.threshold) {
      insights.push({
        ...base(input), confidence: { basis: "Confidence is high because stock balances and thresholds are authoritative.", level: "high", score: 0.95 },
        insightKey: `low_stock:${item.id}`, observation: `${item.label} has reached its configured low-stock threshold.`,
        priority: item.available <= 1 || (product?.cartAdds ?? 0) >= item.available ? "high" : "medium", ruleId: "low_stock",
        subject: { id: item.id, label: `${item.label} · ${item.sku}`, type: "inventory" },
        suggestedExperiments: ["Review replenishment lead time against recent cart demand.", "Test low-stock merchandising only when the claim remains factually accurate."],
        supportingNumbers: [units("available", "Available units", item.available), units("threshold", "Low-stock threshold", item.threshold), count("product_cart_adds", "Product cart additions", product?.cartAdds ?? 0)],
        title: "Stock is below its operating threshold",
      });
    }
  }

  for (const product of input.products) {
    const linkedInventory = inventoryByProduct.get(product.id) ?? [];
    const allVariantsOutOfStock = linkedInventory.length > 0 && linkedInventory.every((item) => item.available === 0);
    if (allVariantsOutOfStock && (product.views >= 10 || product.cartAdds >= 2)) {
      insights.push({
        ...base(input), confidence: confidence(product.views + product.cartAdds * 5, 50, "Product demand events are combined with the derived stock balance across every linked variant."),
        insightKey: `out_of_stock_demand:${product.id}`, observation: `${product.label} is fully out of stock while customers continue to show demand.`,
        priority: product.cartAdds >= 2 ? "high" : "medium", ruleId: "out_of_stock_demand",
        subject: { id: product.id, label: product.label, type: "product" },
        suggestedExperiments: ["Prioritise replenishment or temporarily hide the unavailable product.", "Test an availability-notification message without promising stock dates."],
        supportingNumbers: [units("available", "Available units across variants", 0), count("views", "Product views", product.views), count("cart_adds", "Product cart additions", product.cartAdds)],
        title: "Out-of-stock demand is accumulating",
      });
    }
  }

  const relativeConversionDecline = input.previous.conversionPercent === 0 ? 0 : ((input.previous.conversionPercent - input.current.conversionPercent) / input.previous.conversionPercent) * 100;
  if (input.current.sessions >= 30 && input.previous.sessions >= 30 && relativeConversionDecline >= 25) {
    insights.push({
      ...base(input), confidence: confidence(Math.min(input.current.sessions, input.previous.sessions), 100, "Both equal-length periods contain sufficient consented sessions for comparison."),
      insightKey: "declining_conversion:store", observation: "Paid-order conversion has declined materially against the immediately preceding period.",
      priority: relativeConversionDecline >= 40 ? "high" : "medium", ruleId: "declining_conversion", subject: storeSubject(),
      suggestedExperiments: ["Segment the decline by device and landing source before changing the storefront.", "Test one high-confidence checkout or product-page change at a time."],
      supportingNumbers: [percent("conversion", "Current conversion", input.current.conversionPercent), percent("previous_conversion", "Previous conversion", input.previous.conversionPercent), percent("relative_decline", "Relative decline", relativeConversionDecline)],
      title: "Storefront conversion is declining",
    });
  }

  const refundRate = rate(input.orders.current.refunds, input.orders.current.settledOrders);
  const previousRefundRate = rate(input.orders.previous.refunds, input.orders.previous.settledOrders);
  if (input.orders.current.settledOrders >= 10 && refundRate >= 10) {
    insights.push({
      ...base(input), confidence: confidence(input.orders.current.settledOrders, 40, `${input.orders.current.settledOrders} settled orders created in the period underpin this cohort rule.`),
      insightKey: "elevated_refunds:store", observation: "Refund incidence is elevated among the settled-order cohort created in this period.",
      priority: refundRate >= 20 ? "high" : "medium", ruleId: "elevated_refunds", subject: storeSubject(),
      suggestedExperiments: ["Review refund notes and affected SKUs before changing policy.", "Test clearer product dimensions, materials and imagery for the most-refunded items."],
      supportingNumbers: [count("settled_orders", "Settled orders", input.orders.current.settledOrders), count("refunds", "Refunded orders", input.orders.current.refunds), percent("refund_rate", "Refund rate", refundRate), percent("previous_refund_rate", "Previous refund rate", previousRefundRate)],
      title: "Refund incidence is elevated",
    });
  }

  const overallCheckoutRate = rate(input.current.checkouts, input.current.sessions);
  for (const source of input.sources) {
    const sourceRate = rate(source.checkouts, source.sessions);
    if (source.sessions >= 20 && overallCheckoutRate >= 5 && sourceRate < overallCheckoutRate / 2) {
      insights.push({
        ...base(input), confidence: confidence(source.sessions, 80, `${source.sessions} source-attributed consented sessions underpin this rule.`),
        insightKey: `weak_traffic_source_conversion:${source.id}`, observation: `${source.label} traffic starts checkout at less than half the store-wide rate.`,
        priority: source.sessions >= 80 ? "high" : "medium", ruleId: "weak_traffic_source_conversion",
        subject: { id: source.id, label: source.label, type: "source" },
        suggestedExperiments: ["Align landing-page message and featured collection with the source campaign.", "Test source-specific creative while keeping checkout and revenue attribution claims separate."],
        supportingNumbers: [count("source_sessions", "Source sessions", source.sessions), count("source_checkouts", "Source checkout starts", source.checkouts), percent("source_checkout_rate", "Source checkout rate", sourceRate), percent("overall_checkout_rate", "Store checkout rate", overallCheckoutRate)],
        title: "A traffic source has weak checkout intent",
      });
    }
  }

  const priorityOrder: Readonly<Record<InsightPriority, number>> = { high: 0, medium: 1, low: 2 };
  return insights.sort((left, right) => priorityOrder[left.priority] - priorityOrder[right.priority] || left.insightKey.localeCompare(right.insightKey));
}
