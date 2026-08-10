import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ProductEditor } from "./product-editor";

const api = vi.hoisted(() => ({
  duplicateAdminProduct: vi.fn(),
  getAdminCollectionOptions: vi.fn(),
  getAdminProduct: vi.fn(),
  saveAdminProduct: vi.fn(),
  transitionAdminProduct: vi.fn(),
}));

vi.mock("../../lib/admin-api-client", () => api);
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe("ProductEditor", () => {
  beforeEach(() => {
    api.getAdminCollectionOptions.mockResolvedValue([]);
  });

  it("supports ordered media and variants without exposing inventory quantities", async () => {
    const user = userEvent.setup();
    render(<ProductEditor />);

    expect(await screen.findByRole("heading", { name: "New product" })).toBeVisible();
    expect(screen.getByText(/Stock quantities are managed separately/)).toBeVisible();
    expect(screen.queryByLabelText(/on hand/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/reserved/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/available stock/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/low.stock threshold/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add image" }));
    expect(screen.getAllByLabelText("Image URL")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Add variant" }));
    expect(screen.getAllByLabelText("SKU")).toHaveLength(2);
  });
});
