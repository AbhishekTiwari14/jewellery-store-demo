import { describe, expect, it } from "vitest";

import { ANALYTICS_EVENT_NAMES } from "./events.js";

describe("ANALYTICS_EVENT_NAMES", () => {
  it("contains unique event names", () => {
    const eventNames = Object.values(ANALYTICS_EVENT_NAMES);

    expect(new Set(eventNames).size).toBe(eventNames.length);
  });
});
