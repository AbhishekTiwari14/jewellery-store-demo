import { createDefaultStorefrontMerchandising, type AdminStorefrontConfig } from "@jewellery/config";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { StoreOperationsManager } from "./store-operations-manager";

const api = vi.hoisted(() => ({ getAdminStorefrontConfig: vi.fn(), saveAdminStorefrontConfig: vi.fn() }));
const session = vi.hoisted(() => ({ permissions: ["brand.manage", "marketing.manage"] }));
vi.mock("../../lib/admin-api-client", () => api);
vi.mock("../protected-admin-shell", () => ({ useAdminSession: () => session }));

const brandId = "65a000000000000000000001";
const defaults = createDefaultStorefrontMerchandising({ announcement: { enabled: false, text: "Test" }, contact: { email: "care@example.test", phone: "+919000000001" } });

describe("StoreOperationsManager", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    session.permissions = ["brand.manage", "marketing.manage"];
    api.getAdminStorefrontConfig.mockResolvedValue({ brandId, configuration: defaults, updatedAt: null, version: 1 } satisfies AdminStorefrontConfig);
    api.saveAdminStorefrontConfig.mockImplementation(async (configuration) => ({ brandId, configuration, updatedAt: "2026-09-13T00:00:00.000Z", version: 1 }));
  });

  it("validates a WhatsApp number and safe template before publishing", async () => {
    const user = userEvent.setup();
    render(<StoreOperationsManager section="contact" />);
    await screen.findByRole("heading", { name: "Floating Contact" });
    await user.clear(screen.getByLabelText("Contact address or number"));
    await user.type(screen.getByLabelText("Contact address or number"), "invalid");
    await user.click(screen.getByRole("button", { name: "Publish changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/E.164/);
    expect(api.saveAdminStorefrontConfig).not.toHaveBeenCalled();
  });

  it("publishes the store notice without changing other merchandising", async () => {
    const user = userEvent.setup();
    render(<StoreOperationsManager section="notice" />);
    await screen.findByRole("heading", { name: "Store Notice" });
    await user.click(screen.getByLabelText("Enable store notice"));
    await user.type(screen.getByLabelText("Notice text"), "Orders ship after Diwali.");
    await user.click(screen.getByRole("button", { name: "Publish changes" }));
    await waitFor(() => expect(api.saveAdminStorefrontConfig).toHaveBeenCalledOnce());
    expect(api.saveAdminStorefrontConfig.mock.calls[0]?.[0]).toMatchObject({ storeMode: "normal", storeNotice: { enabled: true, message: "Orders ship after Diwali." } });
  });

  it("restricts the store mode control to owners", async () => {
    session.permissions = ["marketing.manage"];
    render(<StoreOperationsManager section="mode" />);
    await screen.findByRole("heading", { name: "Store Mode" });
    expect(screen.getByLabelText("Mode")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Publish changes" })).toBeDisabled();
  });
});
