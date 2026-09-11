import {
  createDefaultStorefrontMerchandising,
  type AdminStorefrontConfig,
  type StorefrontMerchandising,
} from "@jewellery/config";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HomepageLayoutManager } from "./homepage-layout-manager";

const api = vi.hoisted(() => ({
  deleteAdminMedia: vi.fn(),
  getAdminStorefrontConfig: vi.fn(),
  saveAdminStorefrontConfig: vi.fn(),
  uploadAdminMedia: vi.fn(),
}));

vi.mock("../../lib/admin-api-client", () => api);

const brandId = "65a000000000000000000001";
const defaults = {
  announcement: { enabled: true, text: "Insured delivery." },
  contact: { email: "care@example.test", phone: "+919000000001" },
} as const;

function record(configuration: StorefrontMerchandising): AdminStorefrontConfig {
  return { brandId, configuration, updatedAt: null, version: 1 };
}

describe("HomepageLayoutManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const configuration = createDefaultStorefrontMerchandising(defaults);
    api.getAdminStorefrontConfig.mockResolvedValue(record(configuration));
    api.saveAdminStorefrontConfig.mockImplementation(
      async (input: StorefrontMerchandising) => ({
        brandId,
        configuration: input,
        updatedAt: "2026-09-10T10:00:00.000Z",
        version: 1,
      }),
    );
    api.uploadAdminMedia.mockResolvedValue({
      bytes: 180,
      format: "webp",
      height: 900,
      mediaAssetId: "65a000000000000000000099",
      publicId: "storefront/banner",
      url: "https://images.example.test/banner.webp",
      width: 1600,
    });
    api.deleteAdminMedia.mockResolvedValue({ deleted: true });
  });

  it("toggles and reorders only allowlisted homepage sections", async () => {
    const user = userEvent.setup();
    render(<HomepageLayoutManager />);

    expect(screen.getByText("Loading homepage layout settings...")).toBeVisible();
    await screen.findByRole("heading", { name: "Homepage Layout" });
    await user.click(screen.getByRole("checkbox", { name: "Best Sellers" }));
    await user.click(screen.getByRole("button", { name: "Move New Arrivals up" }));
    await user.click(screen.getByRole("button", { name: "Publish changes" }));

    await waitFor(() => expect(api.saveAdminStorefrontConfig).toHaveBeenCalledOnce());
    const saved = api.saveAdminStorefrontConfig.mock.calls[0]?.[0] as StorefrontMerchandising;
    expect(saved.homepageSections.map(({ enabled, id, order }) => ({ enabled, id, order })))
      .toEqual([
        { enabled: true, id: "featured_collections", order: 0 },
        { enabled: true, id: "featured_products", order: 1 },
        { enabled: true, id: "new_arrivals", order: 2 },
        { enabled: false, id: "best_sellers", order: 3 },
      ]);
    expect(await screen.findByText("Homepage layout changes published.")).toBeVisible();
  });

  it("uploads and publishes a responsive linked banner", async () => {
    const user = userEvent.setup();
    render(<HomepageLayoutManager />);
    await screen.findByRole("heading", { name: "Homepage Layout" });
    await user.click(screen.getByRole("button", { name: "Add banner" }));

    const desktop = new File(["desktop"], "desktop.webp", { type: "image/webp" });
    await user.upload(screen.getByLabelText("Upload desktop image"), desktop);
    await waitFor(() => expect(api.uploadAdminMedia).toHaveBeenCalledWith(desktop, "storefront"));
    await user.type(screen.getByLabelText("Alt text"), "Gold collection campaign");
    await user.selectOptions(screen.getByLabelText("Placement"), "after_featured_collections");
    await user.type(screen.getByLabelText("Optional internal destination"), "/collections/rings");
    await user.click(screen.getByRole("checkbox", { name: "Enable banner" }));
    await user.click(screen.getByRole("button", { name: "Publish changes" }));

    await waitFor(() => expect(api.saveAdminStorefrontConfig).toHaveBeenCalledOnce());
    const saved = api.saveAdminStorefrontConfig.mock.calls[0]?.[0] as StorefrontMerchandising;
    expect(saved.promotionalBanners).toEqual([
      expect.objectContaining({
        alt: "Gold collection campaign",
        desktopImage: "https://images.example.test/banner.webp",
        enabled: true,
        href: "/collections/rings",
        order: 0,
        placement: "after_featured_collections",
      }),
    ]);
  });

  it("persists per-placement banner ordering and supports disable and delete", async () => {
    const configuration = createDefaultStorefrontMerchandising(defaults);
    api.getAdminStorefrontConfig.mockResolvedValueOnce(record({
      ...configuration,
      promotionalBanners: [
        { alt: "First", desktopImage: "https://images.example.test/first.webp", enabled: true, id: "first", mobileImage: "https://images.example.test/first-mobile.webp", order: 0, placement: "after_hero" },
        { alt: "Second", desktopImage: "https://images.example.test/second.webp", enabled: true, id: "second", order: 1, placement: "after_hero" },
        { alt: "Elsewhere", desktopImage: "https://images.example.test/elsewhere.webp", enabled: true, id: "elsewhere", order: 2, placement: "after_new_arrivals" },
      ],
    }));
    const user = userEvent.setup();
    render(<HomepageLayoutManager />);
    await screen.findByRole("heading", { name: "Homepage Layout" });

    const firstCard = screen.getByRole("heading", { name: "First" }).closest("article");
    expect(firstCard).not.toBeNull();
    await user.click(within(firstCard!).getByRole("button", { name: "Remove mobile image" }));
    await user.click(screen.getByRole("button", { name: "Move Second up" }));
    await user.click(within(firstCard!).getByRole("checkbox", { name: "Enable banner" }));
    const elsewhere = screen.getByRole("heading", { name: "Elsewhere" }).closest("article");
    await user.click(within(elsewhere!).getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Publish changes" }));

    await waitFor(() => expect(api.saveAdminStorefrontConfig).toHaveBeenCalledOnce());
    const saved = api.saveAdminStorefrontConfig.mock.calls[0]?.[0] as StorefrontMerchandising;
    expect(saved.promotionalBanners.map(({ enabled, id, mobileImage, order }) => ({ enabled, id, mobileImage, order })))
      .toEqual([
        { enabled: true, id: "second", mobileImage: undefined, order: 0 },
        { enabled: false, id: "first", mobileImage: undefined, order: 1 },
      ]);
  });

  it("rejects incomplete banners without submitting to the API", async () => {
    const user = userEvent.setup();
    render(<HomepageLayoutManager />);
    await screen.findByRole("heading", { name: "Homepage Layout" });
    await user.click(screen.getByRole("button", { name: "Add banner" }));
    await user.click(screen.getByRole("button", { name: "Publish changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/promotionalBanners/i);
    expect(api.saveAdminStorefrontConfig).not.toHaveBeenCalled();
  });

  it("keeps API loading failures recoverable", async () => {
    api.getAdminStorefrontConfig.mockRejectedValueOnce(new Error("Configuration API unavailable."));
    render(<HomepageLayoutManager />);
    expect(await screen.findByText("Configuration API unavailable.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  it("reports upload failures without replacing an existing banner", async () => {
    const configuration = createDefaultStorefrontMerchandising(defaults);
    api.getAdminStorefrontConfig.mockResolvedValueOnce(record({
      ...configuration,
      promotionalBanners: [
        { alt: "Existing campaign", desktopImage: "https://images.example.test/existing.webp", enabled: true, id: "existing", order: 0, placement: "after_hero" },
      ],
    }));
    api.uploadAdminMedia.mockRejectedValueOnce(new Error("Upload service unavailable."));
    const user = userEvent.setup();
    render(<HomepageLayoutManager />);
    await screen.findByRole("heading", { name: "Homepage Layout" });
    const image = new File(["replacement"], "replacement.webp", { type: "image/webp" });
    await user.upload(screen.getByLabelText("Replace desktop image"), image);

    expect(await screen.findByRole("alert")).toHaveTextContent("Upload service unavailable.");
    expect(screen.getByRole("img", { name: "Existing campaign" })).toHaveAttribute(
      "src",
      "https://images.example.test/existing.webp",
    );
  });
});
