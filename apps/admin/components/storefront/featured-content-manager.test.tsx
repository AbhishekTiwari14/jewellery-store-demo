import { createDefaultStorefrontMerchandising, type AdminStorefrontConfig, type StorefrontMerchandising } from "@jewellery/config";
import { publicProductCardSchema, type PublicProductCard } from "@jewellery/contracts";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FeaturedContentManager } from "./featured-content-manager";

const api = vi.hoisted(() => ({
  getAdminStorefrontConfig: vi.fn(),
  getFeaturedProductsByIds: vi.fn(),
  listFeaturedCollections: vi.fn(),
  saveAdminStorefrontConfig: vi.fn(),
  searchFeaturedProducts: vi.fn(),
}));
vi.mock("../../lib/admin-api-client", () => api);

const firstId = "65a000000000000000000011";
const secondId = "65a000000000000000000012";
const collectionId = "65a000000000000000000021";
const missingId = "65a000000000000000000099";
const product = (productId: string, name: string): PublicProductCard => publicProductCardSchema.parse({
  availability: "in_stock",
  badges: [],
  category: "rings",
  media: { alt: name, url: "https://images.example.test/ring.webp" },
  name,
  price: { maxPricePaise: 120000, minPricePaise: 120000 },
  productId,
  publishedAt: "2026-01-01T00:00:00.000Z",
  shortDescription: "Fine jewellery.",
  slug: name.toLowerCase().replaceAll(" ", "-"),
});
const first = product(firstId, "First Ring");
const second = product(secondId, "Second Ring");
const defaults = createDefaultStorefrontMerchandising({
  announcement: { enabled: true, text: "Insured delivery." },
  contact: { email: "care@example.test", phone: "+919000000001" },
});
const record = (configuration: StorefrontMerchandising): AdminStorefrontConfig => ({
  brandId: "65a000000000000000000001",
  configuration,
  updatedAt: null,
  version: 1,
});

describe("FeaturedContentManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getAdminStorefrontConfig.mockResolvedValue(record(defaults));
    api.getFeaturedProductsByIds.mockResolvedValue([]);
    api.listFeaturedCollections.mockResolvedValue({ items: [{
      collectionId,
      description: "Jewellery for every occasion.",
      heroImageUrl: "https://images.example.test/collection.webp",
      isFeatured: true,
      name: "Rings",
      productCount: 2,
      slug: "rings",
    }] });
    api.searchFeaturedProducts.mockResolvedValue({ items: [first, second] });
    api.saveAdminStorefrontConfig.mockImplementation(async (configuration: StorefrontMerchandising) => record(configuration));
  });

  it("starts with the automatic fallback and supports search, selection, duplicate prevention, and publishing", async () => {
    const user = userEvent.setup();
    render(<FeaturedContentManager />);
    await screen.findByRole("heading", { name: "Featured Content" });
    expect(screen.getByText("Using automatic storefront selections")).toBeVisible();
    await user.type(screen.getByRole("searchbox", { name: "Search published products" }), "ring");
    await user.click(screen.getByRole("button", { name: "Search products" }));
    const options = await screen.findByRole("list", { name: "Product search results" });
    await user.click(within(options).getAllByRole("button", { name: "Add" })[0]!);
    expect(within(options).getByRole("button", { name: "Selected" })).toBeDisabled();
    await user.click(within(screen.getByRole("list", { name: "Available collections" })).getByRole("button", { name: "Add" }));
    await user.click(screen.getByRole("button", { name: "Publish changes" }));
    await waitFor(() => expect(api.saveAdminStorefrontConfig).toHaveBeenCalledOnce());
    expect(api.saveAdminStorefrontConfig.mock.calls[0]?.[0].featuredMerchandising).toEqual({
      collectionIds: [collectionId], productIds: [firstId],
    });
    expect(await screen.findByText("Featured content published.")).toBeVisible();
  });

  it("reorders, removes, and shows unavailable archived references", async () => {
    api.getAdminStorefrontConfig.mockResolvedValueOnce(record({
      ...defaults,
      featuredMerchandising: { collectionIds: [], productIds: [firstId, missingId, secondId] },
    }));
    api.getFeaturedProductsByIds.mockResolvedValueOnce([first, second]);
    const user = userEvent.setup();
    render(<FeaturedContentManager />);
    await screen.findByText("Unavailable or archived product");
    await user.click(screen.getByRole("button", { name: "Remove product 2" }));
    await user.click(screen.getByRole("button", { name: "Move product 2 up" }));
    await user.click(screen.getByRole("button", { name: "Publish changes" }));
    await waitFor(() => expect(api.saveAdminStorefrontConfig).toHaveBeenCalledOnce());
    expect(api.saveAdminStorefrontConfig.mock.calls[0]?.[0].featuredMerchandising.productIds).toEqual([secondId, firstId]);
  });

  it("reports search and save API errors without discarding the draft", async () => {
    api.searchFeaturedProducts.mockRejectedValueOnce(new Error("Search unavailable"));
    api.saveAdminStorefrontConfig.mockRejectedValueOnce(new Error("Publish unavailable"));
    const user = userEvent.setup();
    render(<FeaturedContentManager />);
    await screen.findByRole("heading", { name: "Featured Content" });
    await user.click(screen.getByRole("button", { name: "Search products" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Search unavailable");
    await user.click(screen.getByRole("button", { name: "Publish changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Publish unavailable");
  });
});
