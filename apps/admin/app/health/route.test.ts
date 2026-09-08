import { describe, expect, it } from "vitest";

import { GET } from "./route";

describe("admin health route", () => {
  it("does not depend on the API or database", async () => {
    const response = GET();

    await expect(response.json()).resolves.toEqual({
      service: "admin",
      status: "ok",
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
