import { expect, test } from "@playwright/test";

test("browse, select a variant, add, update, persist, and remove a cart item", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto("/search?q=moonstone");
  await Promise.all([
    page.waitForURL(/\/products\/luna-drop-earrings$/, { timeout: 45_000 }),
    page.getByRole("link", { name: "View Luna Drop Earrings" }).click(),
  ]);
  await expect(
    page.getByRole("heading", { level: 1, name: "Luna Drop Earrings" }),
  ).toBeVisible();

  await page.getByRole("radio", { name: /Rose Gold/i }).click();
  await expect(page.getByText("₹31,600").first()).toBeVisible();
  await page.getByRole("button", { name: "Add to bag" }).click();

  const drawer = page.getByRole("dialog", { name: "Shopping bag" });
  await expect(drawer).toBeVisible();
  await drawer
    .getByRole("spinbutton", { name: "Quantity for Luna Drop Earrings" })
    .fill("2");
  await drawer.getByRole("button", { name: "Update" }).click();
  await expect(drawer.getByText("₹63,200")).toBeVisible();
  await drawer.getByRole("link", { name: "View shopping bag" }).click();

  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByText("2 items")).toBeVisible();
  await page.reload();
  await expect(page.getByText("2 items")).toBeVisible();

  await page.getByRole("button", { name: "Remove" }).click();
  await expect(
    page.getByRole("heading", { name: "Your shopping bag is empty." }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Your shopping bag is empty." }),
  ).toBeVisible();
});
