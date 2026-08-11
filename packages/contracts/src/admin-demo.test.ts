import { describe, expect, it } from "vitest";

import { demoResetBodySchema, demoSimulationBodySchema } from "./admin-demo.js";

describe("admin demo contracts", () => {
  it("accepts a bounded deterministic simulation request", () => {
    expect(demoSimulationBodySchema.parse({ from: "2026-08-01", scenario: "healthy_store", seed: "repeatable-seed", to: "2026-08-31" })).toEqual({ from: "2026-08-01", scenario: "healthy_store", seed: "repeatable-seed", to: "2026-08-31" });
    expect(demoSimulationBodySchema.safeParse({ from: "2026-01-01", scenario: "healthy_store", seed: "repeatable-seed", to: "2026-08-31" }).success).toBe(false);
    expect(demoSimulationBodySchema.safeParse({ from: "2026-08-02", scenario: "healthy_store", seed: "repeatable-seed", to: "2026-08-01" }).success).toBe(false);
  });

  it("requires the exact destructive reset phrase", () => {
    expect(demoResetBodySchema.safeParse({ confirmation: "RESET DEMO DATA" }).success).toBe(true);
    expect(demoResetBodySchema.safeParse({ confirmation: "reset demo data" }).success).toBe(false);
  });
});
