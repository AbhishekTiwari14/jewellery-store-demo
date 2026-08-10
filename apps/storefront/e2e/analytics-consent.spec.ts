import { expect, test } from "@playwright/test";

test("analytics remains off until consent and persists an anonymous opt-in", async ({
  page,
}) => {
  const analyticsRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/v1/analytics/events")) {
      analyticsRequests.push(request.url());
    }
  });

  await page.goto("/");
  const banner = page.getByRole("complementary", { name: "Analytics consent" });
  await expect(banner).toBeVisible();
  expect(analyticsRequests).toHaveLength(0);

  await banner.getByRole("button", { name: "Allow analytics" }).click();
  await expect(banner).not.toBeVisible();
  await expect.poll(() => analyticsRequests.length).toBe(1);
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("jewellery_analytics_consent")),
    )
    .toBe("accepted");

  await page.reload();
  await expect(banner).not.toBeVisible();
  await expect.poll(() => analyticsRequests.length).toBe(2);
});

test("declining analytics sends no first-party event", async ({ page }) => {
  let analyticsRequestCount = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/v1/analytics/events")) {
      analyticsRequestCount += 1;
    }
  });
  await page.goto("/");
  await page
    .getByRole("complementary", { name: "Analytics consent" })
    .getByRole("button", { name: "Decline" })
    .click();
  await page.waitForTimeout(250);

  expect(analyticsRequestCount).toBe(0);
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("jewellery_analytics_consent")),
    )
    .toBe("declined");
});
