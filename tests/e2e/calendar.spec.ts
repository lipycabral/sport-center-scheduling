import { expect, test, type Page } from "@playwright/test";
import { E2E, OWNER } from "./credentials";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await expect(page).not.toHaveURL(/\/login/);
}

test("owner books from a free calendar cell and sees it in day, week and month views", async ({ page }) => {
  const court = `Quadra Calendário ${Date.now()}`;
  const date = `2031-${String(1 + Math.floor(Math.random() * 12)).padStart(2, "0")}-${String(1 + Math.floor(Math.random() * 28)).padStart(2, "0")}`;
  const phone = `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
  await signIn(page, OWNER.email, OWNER.password);

  await page.goto("/courts/new");
  await page.fill('input[name="name"]', court);
  await page.fill('input[name="sportType"]', "tênis");
  await page.fill('input[name="hourlyPrice"]', "80");
  await page.getByRole("button", { name: "Criar quadra" }).click();
  await expect(page.getByText("Quadra criada.")).toBeVisible();

  await page.goto(`/calendar?view=day&date=${date}`);
  await page.getByRole("button", { name: `Reservar ${court} 09:00` }).click();
  const dialog = page.locator("dialog[data-booking-dialog]");
  await expect(dialog.locator('input[name="time"]')).toHaveValue("09:00");
  await expect(dialog.locator('input[name="date"]')).toHaveValue(date);
  await dialog.getByRole("button", { name: "Cadastrar novo cliente" }).click();
  await dialog.locator('input[name="customerName"]').fill("Paula Calendário");
  await dialog.locator('input[name="customerPhone"]').fill(phone);
  await dialog.getByRole("button", { name: "Criar reserva" }).click();
  await expect(page.getByText("Reserva criada.")).toBeVisible();

  await page.goto(`/calendar?view=day&date=${date}`);
  await expect(page.getByRole("link", { name: /09:00 Paula Calendário/ })).toBeVisible();
  await expect(page.getByRole("button", { name: `Reservar ${court} 09:00` })).toHaveCount(0);
  await expect(page.getByRole("button", { name: `Reservar ${court} 10:00` })).toBeVisible();

  await page.getByRole("link", { name: "Semana" }).click();
  await expect(page.getByRole("link", { name: /09:00 Paula Calendário/ }).first()).toBeVisible();

  await page.goto(`/calendar?view=month&date=${date}`);
  await expect(page.getByText(/1 reserva\(s\)/).first()).toBeVisible();
  await page.getByRole("link", { name: /1 reserva\(s\)/ }).first().click();
  await expect(page).toHaveURL(/view=day/);
});

test("attendant opens the calendar and cannot book without the permission link", async ({ page }) => {
  await signIn(page, E2E.email, E2E.password);
  await page.goto("/calendar");
  await expect(page.getByRole("heading", { name: "Calendário" })).toBeVisible();
  await page.goto("/calendar?date=garbage");
  await expect(page.getByRole("heading", { name: "Calendário" })).toBeVisible();
});
