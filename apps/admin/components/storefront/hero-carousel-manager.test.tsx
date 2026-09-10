import {
  createDefaultStorefrontMerchandising,
  type AdminStorefrontConfig,
  type StorefrontMerchandising,
} from "@jewellery/config";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HeroCarouselManager } from "./hero-carousel-manager";

const api = vi.hoisted(() => ({
  deleteAdminMedia: vi.fn(),
  getAdminStorefrontConfig: vi.fn(),
  getHeroEditorBootstrap: vi.fn(),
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

const defaultSlides = [
  {
    alt: "Gold necklace on silk",
    ctaLabel: "View the piece",
    desktopImage: "https://images.example.test/necklace.jpg",
    enabled: true,
    heading: "Light in motion",
    href: "/products/gold-necklace",
    id: "default-one",
    order: 0,
  },
  {
    alt: "Diamond ring",
    ctaLabel: "Explore the collection",
    desktopImage: "https://images.example.test/ring.jpg",
    enabled: true,
    heading: "Quiet brilliance",
    href: "/collections/rings",
    id: "default-two",
    order: 1,
  },
] as const;

describe("HeroCarouselManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const configuration = createDefaultStorefrontMerchandising(defaults);
    api.getAdminStorefrontConfig.mockResolvedValue(record(configuration));
    api.getHeroEditorBootstrap.mockResolvedValue({
      collectionDestinations: [
        { href: "/collections/rings", id: "c1", label: "Rings" },
      ],
      defaultSlides,
      productDestinations: [
        { href: "/products/gold-necklace", id: "p1", label: "Gold necklace" },
      ],
    });
    api.saveAdminStorefrontConfig.mockImplementation(
      async (input: StorefrontMerchandising) => ({
        brandId,
        configuration: input,
        updatedAt: "2026-09-09T12:00:00.000Z",
        version: 1,
      }),
    );
    api.uploadAdminMedia.mockResolvedValue({
      bytes: 100,
      format: "webp",
      height: 900,
      mediaAssetId: "65a000000000000000000099",
      publicId: "hero/upload",
      url: "https://images.example.test/uploaded.webp",
      width: 1440,
    });
    api.deleteAdminMedia.mockResolvedValue({ deleted: true });
  });

  it("loads current defaults, reorders them and persists normalized order", async () => {
    const user = userEvent.setup();
    render(<HeroCarouselManager />);

    expect(await screen.findByRole("heading", { name: "Hero Carousel" })).toBeVisible();
    expect(screen.getByRole("heading", { level: 2, name: "Light in motion" })).toBeVisible();
    const cards = document.querySelectorAll<HTMLElement>(".hero-slide-card");
    await user.click(within(cards[1]!).getByRole("button", { name: "Move up" }));
    await user.click(screen.getAllByRole("button", { name: "Publish changes" })[0]!);

    await waitFor(() => expect(api.saveAdminStorefrontConfig).toHaveBeenCalledOnce());
    const saved = api.saveAdminStorefrontConfig.mock.calls[0]?.[0] as StorefrontMerchandising;
    expect(saved.heroCarousel.slides.map(({ id, order }) => ({ id, order }))).toEqual([
      { id: "default-two", order: 0 },
      { id: "default-one", order: 1 },
    ]);
    expect(await screen.findByText("Hero carousel changes published.")).toBeVisible();
  });

  it("duplicates, toggles and deletes slides through accessible controls", async () => {
    const user = userEvent.setup();
    render(<HeroCarouselManager />);
    await screen.findByRole("heading", { name: "Hero Carousel" });

    const firstCard = document.querySelectorAll<HTMLElement>(".hero-slide-card")[0]!;
    await user.click(within(firstCard).getByRole("button", { name: "Duplicate" }));
    expect(document.querySelectorAll(".hero-slide-card")).toHaveLength(3);
    const duplicate = document.querySelectorAll<HTMLElement>(".hero-slide-card")[2]!;
    expect(within(duplicate).getByRole("checkbox", { name: "Enable this slide" })).not.toBeChecked();
    await user.click(within(duplicate).getByRole("button", { name: "Delete" }));
    const dialog = screen.getByRole("dialog", { name: "Delete this hero slide?" });
    await user.click(within(dialog).getByRole("button", { name: "Delete slide" }));
    expect(document.querySelectorAll(".hero-slide-card")).toHaveLength(2);
  });

  it("reuses the media uploader and reports invalid incomplete slides", async () => {
    const user = userEvent.setup();
    render(<HeroCarouselManager />);
    await screen.findByRole("heading", { name: "Hero Carousel" });
    await user.click(screen.getByRole("button", { name: "Add slide" }));

    const newCard = document.querySelectorAll<HTMLElement>(".hero-slide-card")[2]!;
    const desktopFile = new File(["hero"], "hero.webp", { type: "image/webp" });
    await user.upload(
      within(newCard).getByLabelText("Upload desktop image"),
      desktopFile,
    );
    await waitFor(() => expect(api.uploadAdminMedia).toHaveBeenCalledWith(desktopFile, "storefront"));
    await user.click(screen.getAllByRole("button", { name: "Publish changes" })[0]!);

    expect(await screen.findByRole("alert")).toHaveTextContent(/alt/i);
    expect(api.saveAdminStorefrontConfig).not.toHaveBeenCalled();
  });

  it("shows a failed upload without losing the editor", async () => {
    api.uploadAdminMedia.mockRejectedValueOnce(new Error("Upload service unavailable."));
    const user = userEvent.setup();
    render(<HeroCarouselManager />);
    await screen.findByRole("heading", { name: "Hero Carousel" });
    const firstCard = document.querySelectorAll<HTMLElement>(".hero-slide-card")[0]!;
    const file = new File(["hero"], "hero.webp", { type: "image/webp" });

    await user.upload(within(firstCard).getByLabelText("Replace desktop image"), file);

    expect(await within(firstCard).findByRole("alert")).toHaveTextContent("Upload service unavailable.");
    expect(screen.getByRole("heading", { level: 2, name: "Light in motion" })).toBeVisible();
  });

  it("edits content, selects a collection destination and removes a mobile upload", async () => {
    const user = userEvent.setup();
    render(<HeroCarouselManager />);
    await screen.findByRole("heading", { name: "Hero Carousel" });
    const firstCard = document.querySelectorAll<HTMLElement>(".hero-slide-card")[0]!;

    await user.clear(within(firstCard).getByLabelText("Heading"));
    await user.type(within(firstCard).getByLabelText("Heading"), "A new campaign");
    await user.selectOptions(
      within(firstCard).getByLabelText("CTA destination type"),
      "collection",
    );
    const mobileFile = new File(["mobile"], "mobile.webp", {
      type: "image/webp",
    });
    await user.upload(
      within(firstCard).getByLabelText("Upload optional mobile image"),
      mobileFile,
    );
    await user.click(
      within(firstCard).getByRole("button", { name: "Delete uploaded asset" }),
    );
    await user.click(screen.getAllByRole("button", { name: "Publish changes" })[0]!);

    await waitFor(() => expect(api.saveAdminStorefrontConfig).toHaveBeenCalledOnce());
    const saved = api.saveAdminStorefrontConfig.mock.calls[0]?.[0] as StorefrontMerchandising;
    expect(saved.heroCarousel.slides[0]).toMatchObject({
      heading: "A new campaign",
      href: "/collections/rings",
    });
    expect(saved.heroCarousel.slides[0]).not.toHaveProperty("mobileImage");
    expect(api.deleteAdminMedia).toHaveBeenCalledWith(
      "65a000000000000000000099",
    );
  });

  it("keeps the draft visible when publishing fails", async () => {
    api.saveAdminStorefrontConfig.mockRejectedValueOnce(
      new Error("Settings service unavailable."),
    );
    const user = userEvent.setup();
    render(<HeroCarouselManager />);
    await screen.findByRole("heading", { name: "Hero Carousel" });

    await user.click(screen.getAllByRole("button", { name: "Publish changes" })[0]!);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Settings service unavailable.",
    );
    expect(screen.getByRole("heading", { level: 2, name: "Light in motion" })).toBeVisible();
  });
});
