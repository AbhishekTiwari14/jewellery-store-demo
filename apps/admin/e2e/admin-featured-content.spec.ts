import { publicStorefrontConfigSchema } from "@jewellery/config";
import { apiSuccessUnknownSchema, publicProductListSchema } from "@jewellery/contracts";
import { expect, test } from "@playwright/test";

const apiBaseUrl = "http://127.0.0.1:4010/api/v1";

test("owner can publish, reorder, and clear featured homepage content", async ({ page, request }) => {
  test.setTimeout(120_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/login");
  await page.getByLabel("Email address").fill("owner@lunarae.example");
  await page.getByLabel("Password").fill("LunaraeDemo!2026");
  await page.getByRole("button", { name: "Sign in securely" }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
  await expect(page.getByRole("navigation", { name: "Admin navigation" }).getByText("Featured Content")).toBeVisible();

  await page.goto("/storefront/featured-content");
  await expect(page.getByRole("heading", { name: "Featured Content" })).toBeVisible();
  await expect(page.getByText("Using automatic storefront selections")).toBeVisible();

  const productResponse = await request.get(`${apiBaseUrl}/products?q=ring&pageSize=48&sort=name-asc`);
  expect(productResponse.ok()).toBe(true);
  const productEnvelope = apiSuccessUnknownSchema.parse(await productResponse.json());
  const matchingProducts = publicProductListSchema.parse(productEnvelope.data).items;
  expect(matchingProducts.length).toBeGreaterThanOrEqual(2);
  const first = matchingProducts[0];
  const second = matchingProducts[1];
  if (first === undefined || second === undefined) throw new Error("The seeded products were not available.");

  await page.getByRole("searchbox", { name: "Search published products" }).fill("ring");
  await page.getByRole("button", { name: "Search products" }).click();
  const results = page.getByRole("list", { name: "Product search results" });
  await expect(results.locator("li").first()).toBeVisible();
  await results.getByRole("button", { name: "Add" }).first().click();
  await results.getByRole("button", { name: "Add" }).first().click();
  await expect(results.getByRole("button", { name: "Selected" })).toHaveCount(2);
  await expect(results.getByRole("button", { name: "Selected" }).first()).toBeDisabled();

  const selectedProducts = page.locator("section[aria-labelledby='featured-products-heading'] .featured-content__selection li");
  await expect(selectedProducts).toHaveCount(2);
  await page.getByRole("button", { name: "Move product 2 up" }).click();
  await expect(selectedProducts.first()).toContainText(second.name);

  const collections = page.getByRole("list", { name: "Available collections" });
  await collections.getByRole("button", { name: "Add" }).first().click();
  await page.getByRole("button", { name: "Publish changes" }).click();
  await expect(page.getByRole("status")).toHaveText("Featured content published.");

  await page.reload();
  await expect(selectedProducts.first()).toContainText(second.name);
  await expect(selectedProducts.nth(1)).toContainText(first.name);

  const publicResponse = await request.get(`${apiBaseUrl}/brand-config`);
  expect(publicResponse.ok(), await publicResponse.text()).toBe(true);
  const publicEnvelope = apiSuccessUnknownSchema.parse(await publicResponse.json());
  const publicConfig = publicStorefrontConfigSchema.parse(publicEnvelope.data);
  expect(publicConfig.merchandising.featuredMerchandising.productIds).toEqual([second.productId, first.productId]);
  expect(publicConfig.merchandising.featuredMerchandising.collectionIds).toHaveLength(1);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".admin-sidebar")).not.toBeInViewport();
  await page.screenshot({ path: test.info().outputPath("featured-content-mobile.png"), fullPage: true });
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(horizontalOverflow).toBeLessThanOrEqual(1);
  const clippedElements = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>(
      ".featured-content-page, .featured-content-page > *, .featured-content__item",
    ))
      .filter((element) => element.getBoundingClientRect().right > window.innerWidth + 1)
      .map((element) => element.className),
  );
  expect(clippedElements).toEqual([]);
  const internallyOverflowing = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>(".featured-content-page *"))
      .filter((element) => element.scrollWidth > element.clientWidth + 1)
      .slice(0, 10)
      .map((element) => ({
        className: element.className,
        clientWidth: element.clientWidth,
        scrollWidth: element.scrollWidth,
        tag: element.tagName,
      })),
  );
  expect(internallyOverflowing).toEqual([]);
  const clippedText = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>(
      ".featured-content-page h1, .featured-content-page h2, .featured-content__item-name, .featured-content__actions button",
    ))
      .filter((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getBoundingClientRect().right > window.innerWidth + 1;
      })
      .map((element) => `${element.tagName}: ${element.textContent?.trim()}`),
  );
  expect(clippedText).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(await page.locator("[data-nextjs-dialog]").count()).toBe(0);

  await page.getByRole("button", { name: "Remove product 1" }).click();
  await page.getByRole("button", { name: "Remove product 1" }).click();
  await page.getByRole("button", { name: "Remove collection 1" }).click();
  await page.getByRole("button", { name: "Publish changes" }).click();
  await expect(page.getByRole("status")).toHaveText("Featured content published.");
  const clearedResponse = await request.get(`${apiBaseUrl}/brand-config`);
  const clearedEnvelope = apiSuccessUnknownSchema.parse(await clearedResponse.json());
  const clearedConfig = publicStorefrontConfigSchema.parse(clearedEnvelope.data);
  expect(clearedConfig.merchandising.featuredMerchandising).toEqual({ collectionIds: [], productIds: [] });
});
