import { expect, test, type Page } from "@playwright/test";

const owner = {
  email: "owner@lunarae.example",
  password: "LunaraeDemo!2026",
};

async function login(page: Page): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(owner.email);
  await page.getByLabel("Password").fill(owner.password);
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
}

test("owner can reorder, disable and persist existing hero slides", async ({ page }) => {
  test.setTimeout(90_000);
  await login(page);
  await page
    .getByRole("navigation", { name: "Admin navigation" })
    .getByText("Hero Carousel")
    .click();
  await expect(page).toHaveURL(/\/storefront\/hero-carousel$/, {
    timeout: 30_000,
  });
  await expect(page.getByRole("heading", { name: "Hero Carousel" })).toBeVisible({
    timeout: 30_000,
  });

  const cards = page.locator(".hero-slide-card");
  await expect(cards).toHaveCount(4);
  const originalSecondTitle = await cards.nth(1).getByRole("heading", { level: 2 }).innerText();
  await cards.nth(1).getByRole("button", { name: "Move up" }).click();
  await cards.nth(1).getByRole("checkbox", { name: "Enable this slide" }).uncheck();
  await page.getByRole("button", { name: "Publish changes" }).first().click();
  await expect(page.getByText("Hero carousel changes published.")).toBeVisible();

  await page.reload();
  await expect(page.locator(".hero-slide-card").first().getByRole("heading", { level: 2 })).toHaveText(originalSecondTitle);
  await expect(page.locator(".hero-slide-card").nth(1).getByRole("checkbox", { name: "Enable this slide" })).not.toBeChecked();
});

test("hero editor remains usable without horizontal overflow on mobile", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ height: 844, width: 390 });
  await login(page);
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .getByRole("navigation", { name: "Admin navigation" })
    .getByText("Hero Carousel")
    .click();
  await expect(page.getByRole("heading", { name: "Hero Carousel" })).toBeVisible({
    timeout: 30_000,
  });

  const overflowingElements = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>("body *"))
      .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
      .slice(0, 8)
      .map((element) => ({
        className: element.className,
        parentClassName: element.parentElement?.className ?? "",
        right: Math.round(element.getBoundingClientRect().right),
        tag: element.tagName,
        text: element.textContent?.trim().slice(0, 60) ?? "",
      })),
  );
  expect(overflowingElements).toEqual([]);
  await expect(page.getByRole("button", { name: "Add slide" })).toBeVisible();
});
