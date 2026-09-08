import { expect, test } from "@playwright/test";

test("homepage carousel supports navigation and real catalogue destinations", async ({
  page,
}) => {
  test.setTimeout(480_000);
  const frameworkErrors: string[] = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydration|uncaught|error boundary|react error/i.test(message.text())
    ) {
      frameworkErrors.push(message.text());
    }
  });

  await page.goto("/");
  const carousel = page.getByRole("region", { name: "Featured jewellery" });
  await expect(carousel).toBeVisible();
  await expect(carousel.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(carousel.locator("img").first()).toHaveAttribute("loading", "eager");
  await expect(carousel.getByRole("button", { name: /show slide/i })).toHaveCount(4);

  await carousel.getByRole("button", { name: "Show next hero slide" }).click();
  const productSlide = carousel.getByRole("group", { name: "2 of 4" });
  await expect(productSlide).toHaveAttribute("aria-hidden", "false");
  const productCta = productSlide.getByRole("link");
  await expect(productCta).toHaveAttribute("href", /^\/products\/[a-z0-9-]+$/);
  await productCta.click();
  await expect(page).toHaveURL(/\/products\/[a-z0-9-]+$/, {
    timeout: 180_000,
  });
  await page.reload();
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();

  await page.goto("/");
  const refreshedCarousel = page.getByRole("region", {
    name: "Featured jewellery",
  });
  await refreshedCarousel
    .getByRole("button", { name: /^Show slide 3:/ })
    .click();
  const collectionSlide = refreshedCarousel.getByRole("group", {
    name: "3 of 4",
  });
  const collectionCta = collectionSlide.getByRole("link");
  await expect(collectionCta).toHaveAttribute(
    "href",
    /^\/collections\/[a-z0-9-]+$/,
  );
  await collectionCta.click();
  await expect(page).toHaveURL(/\/collections\/[a-z0-9-]+$/, {
    timeout: 180_000,
  });
  await page.reload();
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("[data-nextjs-dialog]")).toHaveCount(0);
  expect(frameworkErrors).toEqual([]);
});

for (const viewport of [
  { height: 900, label: "desktop", width: 1_440 },
  { height: 768, label: "tablet", width: 1_024 },
  { height: 844, label: "mobile 390", width: 390 },
  { height: 800, label: "mobile 360", width: 360 },
] as const) {
  test(`homepage hero has no horizontal overflow at ${viewport.label}`, async ({
    page,
  }) => {
    await page.setViewportSize({ height: viewport.height, width: viewport.width });
    await page.goto("/");
    await expect(
      page.getByRole("region", { name: "Featured jewellery" }),
    ).toBeVisible();
    const firstSlide = page.getByRole("group", { name: "1 of 4" });
    const copy = firstSlide.locator(".hero-carousel__copy");
    const visual = firstSlide.locator(".hero-carousel__visual");
    const [copyBox, visualBox] = await Promise.all([
      copy.boundingBox(),
      visual.boundingBox(),
    ]);

    expect(copyBox).not.toBeNull();
    expect(visualBox).not.toBeNull();
    expect(await visual.evaluate((element) => getComputedStyle(element).position)).toBe(
      "absolute",
    );

    if (copyBox !== null && visualBox !== null) {
      const copyCentreX = copyBox.x + copyBox.width / 2;
      const copyCentreY = copyBox.y + copyBox.height / 2;
      expect(copyCentreX).toBeGreaterThanOrEqual(visualBox.x);
      expect(copyCentreX).toBeLessThanOrEqual(visualBox.x + visualBox.width);
      expect(copyCentreY).toBeGreaterThanOrEqual(visualBox.y);
      expect(copyCentreY).toBeLessThanOrEqual(visualBox.y + visualBox.height);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  });
}

test("reduced-motion preference disables automatic slide changes", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const firstSlide = page.getByRole("group", { name: "1 of 4" });
  await expect(firstSlide).toHaveAttribute("aria-hidden", "false");
  await page.waitForTimeout(6_500);
  await expect(firstSlide).toHaveAttribute("aria-hidden", "false");
});
