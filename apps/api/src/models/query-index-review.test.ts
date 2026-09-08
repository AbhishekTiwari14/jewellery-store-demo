import { describe, expect, it } from "vitest";

import { AdminSessionModel, AnalyticsEventModel, CartModel, InventoryItemModel, InventoryReservationModel, MetricRollupModel, OrderModel, ProductModel, RazorpayWebhookEventModel, ReportModel, StorefrontConfigModel } from "./index.js";

describe("critical query index review", () => {
  it.each([
    [AdminSessionModel, ["admin_session_token_hash_unique", "admin_session_expiry_ttl", "admin_session_user_active"]],
    [CartModel, ["cart_brand_id_unique", "cart_expiry_ttl", "cart_status_activity"]],
    [ProductModel, ["product_brand_slug_unique", "product_variant_sku_unique", "product_public_catalogue", "product_catalogue_text"]],
    [InventoryItemModel, ["inventory_brand_sku_unique", "inventory_stock_monitoring"]],
    [InventoryReservationModel, ["inventory_reservation_id_unique", "inventory_reservation_expiry"]],
    [OrderModel, ["order_brand_number_unique", "order_checkout_idempotency_unique", "order_provider_order_unique", "order_status_created"]],
    [AnalyticsEventModel, ["analytics_event_source_unique", "analytics_event_name_time"]],
    [MetricRollupModel, ["metric_rollup_daily_unique", "metric_rollup_brand_day"]],
    [ReportModel, ["report_period_unique", "report_status_created"]],
    [RazorpayWebhookEventModel, ["razorpay_event_id_unique", "razorpay_event_status_received"]],
    [StorefrontConfigModel, ["storefront_config_brand_unique"]],
  ] as const)("keeps reviewed indexes on %s", (model, expected) => {
    const names = model.schema.indexes().flatMap(([, options]) => options.name === undefined ? [] : [options.name]);
    expect(names).toEqual(expect.arrayContaining([...expected]));
  });
});
