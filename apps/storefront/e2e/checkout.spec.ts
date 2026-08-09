import { expect, test, type Page } from "@playwright/test";

async function addDemoProduct(page: Page) {
  await page.goto("/products/luna-drop-earrings");
  await expect(
    page.getByRole("heading", { level: 1, name: "Luna Drop Earrings" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add to bag" }).click();
  const drawer = page.getByRole("dialog", { name: "Shopping bag" });
  await expect(drawer).toBeVisible();
  await drawer.getByRole("link", { name: "View shopping bag" }).click();
  await page.getByRole("link", { name: "Continue to checkout" }).click();
  await expect(page).toHaveURL(/\/checkout$/);
}

async function fillGuestDetails(page: Page) {
  await page.getByLabel("Full name").fill("Demo Customer");
  await page.getByLabel("Email").fill("demo.customer@example.test");
  await page.getByLabel("Phone").fill("+919876543210");
  await page.getByLabel("Recipient name").fill("Demo Customer");
  await page.getByLabel("Address line 1").fill("14 Fictional Demo Avenue");
  await page.getByLabel("City").fill("Mumbai");
  await page.getByLabel("State").fill("Maharashtra");
  await page.getByLabel("PIN code").fill("400001");
}

test("completes a successful guest demo checkout", async ({ page }) => {
  test.setTimeout(90_000);
  await addDemoProduct(page);
  await expect(
    page.getByText("No real payment will be charged."),
  ).toBeVisible();
  await fillGuestDetails(page);
  await page.getByLabel("Simulated outcome").selectOption("success");
  await page.getByRole("button", { name: "Place demo order" }).click();

  await expect(
    page.getByRole("heading", { name: "Order confirmed" }),
  ).toBeVisible();
  const orderNumber = await page.getByText(/^ORD-\d{4}-[A-F0-9]{10}$/).textContent();
  expect(orderNumber).not.toBeNull();
  await page.getByRole("link", { name: "View order confirmation" }).click();
  await expect(page).toHaveURL(/\/order-confirmation\?token=/);
  await expect(
    page.getByRole("heading", { name: "Order confirmed" }),
  ).toBeVisible();
  await expect(page.getByText("Payment confirmed")).toBeVisible();
  await expect(
    page.getByText("Preparing your order", { exact: true }),
  ).toBeVisible();

  await page.goto("/track-order");
  await page.getByLabel("Order number").fill(orderNumber ?? "");
  await page.getByLabel("Checkout email").fill("demo.customer@example.test");
  await page.getByRole("button", { name: "Track order" }).click();
  await expect(
    page.getByRole("heading", { name: "Your order journey" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Track another order" }).click();
  await page.getByLabel("Order number").fill(orderNumber ?? "");
  await page.getByLabel("Checkout email").fill("wrong.customer@example.test");
  await page.getByRole("button", { name: "Track order" }).click();
  await expect(
    page.getByText("Order details could not be verified.", { exact: true }),
  ).toBeVisible();

  await page.goto("/checkout");
  await expect(
    page.getByRole("heading", { name: "Your shopping bag is empty." }),
  ).toBeVisible();
});

test("releases inventory after a failed demo payment", async ({ page }) => {
  test.setTimeout(90_000);
  await addDemoProduct(page);
  await fillGuestDetails(page);
  await page.getByLabel("Simulated outcome").selectOption("failure");
  await page.getByRole("button", { name: "Place demo order" }).click();

  await expect(
    page.getByRole("heading", { name: "Payment was not completed" }),
  ).toBeVisible();
  await expect(
    page.getByText("No charge was made and the reserved pieces are available again."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Try another demo payment" }).click();
  await expect(
    page.getByRole("button", { name: "Place demo order" }),
  ).toBeVisible();
});
