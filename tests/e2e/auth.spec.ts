import { expect, test } from "@playwright/test";
import { E2E } from "./credentials";

test("anonymous visitors are sent to the login page", async ({ page }) => {
  await page.goto("/calendar");
  await expect(page).toHaveURL(/\/login\?next=%2Fcalendar/);
});

test("wrong password shows an error and stays on login", async ({ page }) => {
  await page.goto("/login");
  await page.fill('input[name="email"]', E2E.email);
  await page.fill('input[name="password"]', "wrong-password-123");
  await page.click('button[type="submit"]');
  await expect(page.getByText("E-mail ou senha inválidos.")).toBeVisible();
});

test("attendant logs in, sees only permitted menu items and logs out", async ({ page }) => {
  await page.goto("/login");
  await page.fill('input[name="email"]', E2E.email);
  await page.fill('input[name="password"]', E2E.password);
  await page.click('button[type="submit"]');
  await expect(page.getByRole("link", { name: "Calendário" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Reservas" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Configurações" })).toHaveCount(0);

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/bookings");
  await expect(page).toHaveURL(/\/login/);
});

test("an expired access token is renewed through the refresh cookie", async ({ page, context }) => {
  await page.goto("/login");
  await page.fill('input[name="email"]', E2E.email);
  await page.fill('input[name="password"]', E2E.password);
  await page.click('button[type="submit"]');
  await expect(page.getByRole("link", { name: "Calendário" })).toBeVisible();
  await context.clearCookies({ name: "access_token" });
  await page.goto("/bookings");
  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.getByRole("link", { name: "Calendário" })).toBeVisible();
});
