import {
  createDefaultStorefrontMerchandising,
  type AdminStorefrontConfig,
  type StorefrontMerchandising,
} from "@jewellery/config";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AnnouncementBarManager } from "./announcement-bar-manager";
import { PromotionalPopupManager } from "./promotional-popup-manager";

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

describe("storefront promotion managers", () => {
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
      bytes: 120,
      format: "webp",
      height: 900,
      mediaAssetId: "65a000000000000000000099",
      publicId: "storefront/popup",
      url: "https://images.example.test/popup.webp",
      width: 720,
    });
    api.deleteAdminMedia.mockResolvedValue({ deleted: true });
  });

  it("publishes linked scrolling announcement settings and preserves other merchandising", async () => {
    const user = userEvent.setup();
    render(<AnnouncementBarManager />);

    expect(screen.getByText("Loading announcement bar settings...")).toBeVisible();
    await screen.findByRole("heading", { name: "Announcement Bar" });
    await user.clear(screen.getByLabelText("Text"));
    await user.type(screen.getByLabelText("Text"), "Private preview appointments this weekend.");
    await user.type(screen.getByLabelText("Optional internal destination"), "/collections/rings");
    await user.selectOptions(screen.getByLabelText("Presentation"), "scrolling");
    await user.selectOptions(screen.getByLabelText("Scrolling speed"), "fast");
    await user.click(screen.getByRole("button", { name: "Publish changes" }));

    await waitFor(() => expect(api.saveAdminStorefrontConfig).toHaveBeenCalledOnce());
    const saved = api.saveAdminStorefrontConfig.mock.calls[0]?.[0] as StorefrontMerchandising;
    expect(saved.announcementBar).toEqual({
      enabled: true,
      href: "/collections/rings",
      scrolling: true,
      speedSeconds: 15,
      text: "Private preview appointments this weekend.",
    });
    expect(saved.heroCarousel).toEqual(
      createDefaultStorefrontMerchandising(defaults).heroCarousel,
    );
    expect(await screen.findByText("Announcement bar changes published.")).toBeVisible();
  });

  it("rejects an external announcement destination without calling the API", async () => {
    const user = userEvent.setup();
    render(<AnnouncementBarManager />);
    await screen.findByRole("heading", { name: "Announcement Bar" });
    await user.type(
      screen.getByLabelText("Optional internal destination"),
      "https://untrusted.example",
    );
    await user.click(screen.getByRole("button", { name: "Publish changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/safe internal paths/i);
    expect(api.saveAdminStorefrontConfig).not.toHaveBeenCalled();
  });

  it("shows an announcement API loading failure", async () => {
    api.getAdminStorefrontConfig.mockRejectedValueOnce(new Error("Configuration API unavailable."));
    render(<AnnouncementBarManager />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Configuration API unavailable.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
  });

  it("uploads and publishes a promotional popup", async () => {
    const user = userEvent.setup();
    render(<PromotionalPopupManager />);

    await screen.findByRole("heading", { name: "Promotional Popup" });
    await user.click(screen.getByRole("checkbox", { name: "Enable promotional popup" }));
    const image = new File(["popup"], "popup.webp", { type: "image/webp" });
    await user.upload(screen.getByLabelText("Upload promotional image"), image);
    await waitFor(() => expect(api.uploadAdminMedia).toHaveBeenCalledWith(image, "storefront"));
    await user.selectOptions(screen.getByLabelText("Delay"), "2000");
    await user.selectOptions(screen.getByLabelText("Frequency"), "always");
    await user.type(screen.getByLabelText("Optional alternative text"), "Bridal jewellery edit");
    await user.type(screen.getByLabelText("Optional internal destination"), "/collections/bridal");
    await user.click(screen.getByRole("button", { name: "Publish changes" }));

    await waitFor(() => expect(api.saveAdminStorefrontConfig).toHaveBeenCalledOnce());
    const saved = api.saveAdminStorefrontConfig.mock.calls[0]?.[0] as StorefrontMerchandising;
    expect(saved.promoPopup).toEqual({
      alt: "Bridal jewellery edit",
      delayMs: 2_000,
      enabled: true,
      frequency: "always",
      href: "/collections/bridal",
      image: "https://images.example.test/popup.webp",
    });
  });

  it("requires an image before enabling the popup and keeps the editor visible after save failure", async () => {
    const user = userEvent.setup();
    render(<PromotionalPopupManager />);
    await screen.findByRole("heading", { name: "Promotional Popup" });
    await user.click(screen.getByRole("checkbox", { name: "Enable promotional popup" }));
    await user.click(screen.getByRole("button", { name: "Publish changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/requires an image/i);
    expect(api.saveAdminStorefrontConfig).not.toHaveBeenCalled();

    const image = new File(["popup"], "popup.webp", { type: "image/webp" });
    await user.upload(screen.getByLabelText("Upload promotional image"), image);
    api.saveAdminStorefrontConfig.mockRejectedValueOnce(new Error("Settings save failed."));
    await user.click(screen.getByRole("button", { name: "Publish changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Settings save failed.");
    expect(screen.getByRole("heading", { name: "Promotional Popup" })).toBeVisible();
  });

  it("reports a popup upload failure without replacing its preview", async () => {
    const configured = createDefaultStorefrontMerchandising(defaults);
    api.getAdminStorefrontConfig.mockResolvedValueOnce(record({
      ...configured,
      promoPopup: {
        alt: "Existing campaign",
        delayMs: 0,
        enabled: true,
        frequency: "once_per_session",
        image: "https://images.example.test/existing.webp",
      },
    }));
    api.uploadAdminMedia.mockRejectedValueOnce(new Error("Upload service unavailable."));
    const user = userEvent.setup();
    render(<PromotionalPopupManager />);
    await screen.findByRole("heading", { name: "Promotional Popup" });
    const editor = screen.getByRole("heading", { name: "Promotional Popup" }).closest("main")!;
    await user.upload(within(editor).getByLabelText("Replace promotional image"), new File(["new"], "new.webp", { type: "image/webp" }));

    expect(await within(editor).findByRole("alert")).toHaveTextContent("Upload service unavailable.");
    expect(screen.getByRole("img", { name: "Existing campaign" })).toHaveStyle({
      backgroundImage: 'url("https://images.example.test/existing.webp")',
    });
  });
});
