import { adminStorefrontConfigSchema } from "@jewellery/config";
import { apiSuccessUnknownSchema, publicCollectionListSchema, publicProductListSchema } from "@jewellery/contracts";
import { expect, test } from "@playwright/test";

import { DEMO_OWNER_EMAIL } from "../../api/src/seeds/demo-data.js";
import { DEMO_TEST_OWNER_PASSWORD } from "../../api/src/test-support/demo-credentials.js";

const apiBaseUrl = "http://127.0.0.1:4010/api/v1";

test("published featured references drive the server-rendered homepage grids", async ({ page, request }) => {
  test.setTimeout(180_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  const featuredProducts = page.locator("section.catalogue-section").first().locator(".product-card h3");
  const featuredCollections = page.locator("section.collection-feature .collection-card h3");
  const automaticNames = (await featuredProducts.allTextContents()).map((name) => name.trim());
  expect(automaticNames.length).toBeGreaterThan(0);

  const [productResponse, collectionResponse] = await Promise.all([
    request.get(`${apiBaseUrl}/products?pageSize=48&sort=name-asc`),
    request.get(`${apiBaseUrl}/collections`),
  ]);
  expect(productResponse.ok()).toBe(true);
  expect(collectionResponse.ok()).toBe(true);
  const products = publicProductListSchema.parse(apiSuccessUnknownSchema.parse(await productResponse.json()).data).items;
  const collections = publicCollectionListSchema.parse(apiSuccessUnknownSchema.parse(await collectionResponse.json()).data).items;
  const selectedProducts = products.slice(-2).reverse();
  const selectedCollections = collections.slice(-2).reverse();
  expect(selectedProducts).toHaveLength(2);
  expect(selectedCollections).toHaveLength(2);
  expect(automaticNames.slice(0, 2)).not.toEqual(selectedProducts.map((product) => product.name));

  const login = await request.post(`${apiBaseUrl}/admin/auth/login`, {
    data: { email: DEMO_OWNER_EMAIL, password: DEMO_TEST_OWNER_PASSWORD },
  });
  expect(login.ok()).toBe(true);
  const cookie = login.headers()["set-cookie"]?.split(";")[0];
  if (cookie === undefined) throw new Error("The E2E owner session cookie was not set.");
  const headers = { Cookie: cookie };
  const configResponse = await request.get(`${apiBaseUrl}/admin/storefront-config`, { headers });
  expect(configResponse.ok()).toBe(true);
  const adminConfig = adminStorefrontConfigSchema.parse(apiSuccessUnknownSchema.parse(await configResponse.json()).data);

  const updated = await request.put(`${apiBaseUrl}/admin/storefront-config`, {
    data: {
      ...adminConfig.configuration,
      featuredMerchandising: {
        collectionIds: selectedCollections.map((collection) => collection.collectionId),
        productIds: selectedProducts.map((product) => product.productId),
      },
    },
    headers,
  });
  expect(updated.ok(), await updated.text()).toBe(true);

  await expect(async () => {
    await page.goto("/");
    await expect(featuredProducts).toHaveText(selectedProducts.map((product) => product.name));
    await expect(featuredCollections).toHaveText(selectedCollections.map((collection) => collection.name));
  }).toPass({ intervals: [1_000, 5_000, 10_000], timeout: 90_000 });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(featuredProducts).toHaveText(selectedProducts.map((product) => product.name));
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  expect(await page.locator("[data-nextjs-dialog]").count()).toBe(0);
  expect(pageErrors).toEqual([]);

  const cleared = await request.put(`${apiBaseUrl}/admin/storefront-config`, {
    data: {
      ...adminConfig.configuration,
      featuredMerchandising: { collectionIds: [], productIds: [] },
    },
    headers,
  });
  expect(cleared.ok(), await cleared.text()).toBe(true);
});
