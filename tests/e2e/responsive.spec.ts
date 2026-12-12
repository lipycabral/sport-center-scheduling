import { expect, test, type Page } from "@playwright/test";
import { E2E, OWNER } from "./credentials";

const VIEWPORTS = [
  { name: "phone", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 800 },
];

async function noHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

for (const vp of VIEWPORTS) {
  test.describe(vp.name, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test("public booking page fits the screen", async ({ page }) => {
      await page.goto(`http://${E2E.host}/book`);
      await expect(page.getByRole("heading", { name: E2E.tenantName })).toBeVisible();
      await noHorizontalOverflow(page);
      await page.getByRole("link", { name: /Quadra Pública/ }).click();
      await expect(page.getByRole("button", { name: "Ver horários" })).toBeVisible();
      await noHorizontalOverflow(page);
    });
  });
}

test("admin pages fit phone, tablet and desktop screens", async ({ page }) => {
  await page.goto("/login");
  await page.fill('input[name="email"]', OWNER.email);
  await page.fill('input[name="password"]', OWNER.password);
  await page.click('button[type="submit"]');
  await expect(page).not.toHaveURL(/\/login/);
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const path of ["/dashboard", "/calendar", "/calendar?view=month", "/bookings", "/bookings/new", "/courts", "/customers", "/employees", "/reports", "/settings"]) {
      await page.goto(path);
      await expect(page.getByRole("main")).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${vp.name} ${path}`).toBeLessThanOrEqual(0);
    }
  }
});
