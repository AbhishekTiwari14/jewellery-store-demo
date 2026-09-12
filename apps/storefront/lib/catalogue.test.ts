import { productListQuerySchema } from "@jewellery/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { productCardFixture } from "../test/catalogue-fixture";
import {
  catalogueQueryToSearchParams,
  fetchCollections,
  fetchProducts,
  parseCatalogueQuery,
} from "./catalogue";

const originalApiUrl = process.env.NEXT_PUBLIC_API_URL;

afterEach(() => {
  vi.unstubAllGlobals();

  if (originalApiUrl === undefined) {
    delete process.env.NEXT_PUBLIC_API_URL;
  } else {
    process.env.NEXT_PUBLIC_API_URL = originalApiUrl;
  }
});

describe("storefront catalogue data", () => {
  it("validates URL filters and defaults searches to relevance", () => {
    expect(
      parseCatalogueQuery(
        { page: "2", q: "moonstone" },
        { defaultToRelevance: true },
      ),
    ).toMatchObject({ page: 2, q: "moonstone", sort: "relevance" });
    expect(() => parseCatalogueQuery({ page: ["1", "2"] })).toThrow(
      "invalid filters",
    );
  });

  it("accepts the empty controls included in filter-form URLs", () => {
    expect(
      parseCatalogueQuery({
        category: "rings",
        colour: "",
        inStock: "",
        material: "",
        q: "",
        sort: "featured",
      }),
    ).toEqual({
      category: "rings",
      page: 1,
      pageSize: 12,
      sort: "featured",
    });
  });

  it("serialises only active filters and non-default pagination", () => {
    const query = productListQuerySchema.parse({
      category: "rings",
      inStock: "true",
      page: "3",
    });

    expect(catalogueQueryToSearchParams(query).toString()).toBe(
      "category=rings&inStock=true&page=3",
    );
  });

  it("serialises featured product IDs as one validated batch query", () => {
    const ids = ["65a000000000000000000001", "65a000000000000000000002"];
    const query = productListQuerySchema.parse({ ids: ids.join(","), pageSize: "2" });
    expect(catalogueQueryToSearchParams(query).get("ids")).toBe(ids.join(","));
    expect(catalogueQueryToSearchParams(query).get("pageSize")).toBe("2");
  });

  it("validates product-list API responses before rendering", async () => {
    process.env.NEXT_PUBLIC_API_URL = "https://api.example.test";
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            facets: {
              categories: ["rings"],
              colours: [],
              materials: [],
              priceRange: null,
            },
            items: [productCardFixture],
            pagination: {
              page: 1,
              pageSize: 12,
              totalItems: 1,
              totalPages: 1,
            },
          },
          success: true,
        }),
        { headers: { "Content-Type": "application/json" }, status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchProducts(productListQuerySchema.parse({}));

    expect(result.items[0]?.name).toBe("Moonstone Ring");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/api/v1/products",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("revalidates collection merchandising without caching stock-sensitive products", async () => {
    process.env.NEXT_PUBLIC_API_URL = "https://api.example.test";
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ data: { items: [] }, success: true }), {
        headers: { "Content-Type": "application/json" },
        status: 200,
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await fetchCollections();

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.test/api/v1/collections",
      expect.objectContaining({ next: { revalidate: 300 } }),
    );
  });
});
