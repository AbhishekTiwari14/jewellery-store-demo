import { describe, expect, it } from "vitest";

import { resolveFeaturedItems } from "./homepage-featured";

const products = [
  { id: "first", name: "First" },
  { id: "second", name: "Second" },
  { id: "third", name: "Third" },
] as const;
const fallback = [products[0], products[1]];
const idOf = (item: (typeof products)[number]) => item.id;

describe("homepage featured selections", () => {
  it("preserves automatic selections when no IDs are configured", () => {
    expect(resolveFeaturedItems([], products, idOf, fallback)).toEqual(fallback);
  });

  it("uses saved order and ignores duplicate or unavailable references", () => {
    expect(resolveFeaturedItems(["third", "missing", "first", "third"], products, idOf, fallback))
      .toEqual([products[2], products[0]]);
  });

  it("falls back when all selected records are missing or archived", () => {
    expect(resolveFeaturedItems(["missing"], products, idOf, fallback)).toEqual(fallback);
  });

  it("keeps an explicitly selected single item without filling from automatic results", () => {
    expect(resolveFeaturedItems(["second"], products, idOf, fallback)).toEqual([products[1]]);
  });
});
