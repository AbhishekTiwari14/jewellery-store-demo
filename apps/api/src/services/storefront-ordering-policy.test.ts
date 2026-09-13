import { describe, expect, it, vi } from "vitest";

import { StorefrontOrderingPolicy } from "./storefront-ordering-policy.js";

describe("StorefrontOrderingPolicy", () => {
  it("keeps the no-document default in normal mode", async () => {
    const findMode = vi.fn(async () => null);
    await expect(new StorefrontOrderingPolicy({ findMode }).requireOrderingEnabled("brand-id")).resolves.toBeUndefined();
    expect(findMode).toHaveBeenCalledWith("brand-id");
  });

  it.each(["catalogue", "orders_paused"] as const)("rejects new ordering in %s mode", async (mode) => {
    const policy = new StorefrontOrderingPolicy({ findMode: async () => mode });
    await expect(policy.requireOrderingEnabled("brand-id")).rejects.toMatchObject({ code: "CONFLICT", statusCode: 409 });
  });
});
