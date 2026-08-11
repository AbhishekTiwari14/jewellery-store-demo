import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BusinessSettingsPage } from "./business-settings-page";

const mocks = vi.hoisted(() => ({
  getAdminSettings: vi.fn(),
  saveAdminSettings: vi.fn(),
}));

vi.mock("../../lib/admin-api-client", () => ({
  getAdminSettings: mocks.getAdminSettings,
  saveAdminSettings: mocks.saveAdminSettings,
}));

const settings = {
  brandId: "64f1234567890abcdef12345",
  contact: {
    email: "care@example.test",
    phone: "+919876543210",
  },
  features: {
    analyticsEnabled: false,
    discountCodesEnabled: true,
    orderTrackingEnabled: true,
    searchEnabled: true,
  },
  legalName: "Private Jewellery Limited",
  name: "Private Jewellery",
  reportRecipients: ["owner@example.test"],
  seo: {
    description: "Private jewellery selected with intention.",
    title: "Private Jewellery",
  },
  tagline: "Jewellery selected with intention.",
  theme: {
    accentColour: "#B8894A",
    backgroundColour: "#FAF7F2",
    bodyFontFamily: "Inter",
    headingFontFamily: "Georgia",
    primaryColour: "#241B18",
    secondaryColour: "#E9DED2",
    textColour: "#332925",
  },
  timezone: "Asia/Kolkata",
} as const;

describe("BusinessSettingsPage", () => {
  beforeEach(() => {
    mocks.getAdminSettings.mockResolvedValue(settings);
    mocks.saveAdminSettings.mockImplementation(async (input: object) => ({
      brandId: settings.brandId,
      ...input,
    }));
  });

  it("loads private reporting settings and submits a validated owner update", async () => {
    const user = userEvent.setup();
    render(<BusinessSettingsPage />);

    expect(
      await screen.findByRole("heading", { name: "Business settings" }),
    ).toBeVisible();
    expect(screen.getByLabelText("Report recipients, one per line")).toHaveValue(
      "owner@example.test",
    );
    expect(screen.getByText(/Text\/background contrast:/)).toHaveTextContent("WCAG AA pass");
    await user.clear(screen.getByLabelText("Display name"));
    await user.type(screen.getByLabelText("Display name"), "Rebranded Jewellery");
    expect(screen.getByRole("heading", { name: "Rebranded Jewellery" })).toBeVisible();
    await user.clear(screen.getByLabelText("Report recipients, one per line"));
    await user.type(
      screen.getByLabelText("Report recipients, one per line"),
      "owner@example.test\noperations@example.test",
    );
    await user.click(screen.getByRole("button", { name: "Save business settings" }));

    expect(mocks.saveAdminSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        reportRecipients: ["owner@example.test", "operations@example.test"],
        timezone: "Asia/Kolkata",
      }),
    );
    expect(await screen.findByText("Protected business settings saved.")).toBeVisible();
  });
});
