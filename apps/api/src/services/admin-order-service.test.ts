import { describe, expect, it } from "vitest";

import { ADMIN_FULFILMENT_TRANSITIONS, ADMIN_ORDER_TRANSITIONS } from "./admin-order-service.js";

describe("admin order state maps", () => {
  it("requires every fulfilment step in sequence", () => {
    expect(ADMIN_FULFILMENT_TRANSITIONS).toMatchObject({
      unfulfilled: ["processing"], processing: ["packed"], packed: ["shipped"],
      shipped: ["delivered"], delivered: ["returned"], returned: [],
    });
  });

  it("keeps terminal refunds terminal and returns explicit", () => {
    expect(ADMIN_ORDER_TRANSITIONS.confirmed).toEqual(["cancelled", "return_requested", "refunded"]);
    expect(ADMIN_ORDER_TRANSITIONS.return_requested).toEqual(["returned"]);
    expect(ADMIN_ORDER_TRANSITIONS.refunded).toEqual([]);
  });
});
