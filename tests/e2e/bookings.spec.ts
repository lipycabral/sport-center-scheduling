import { expect, test, type Page } from "@playwright/test";
import { E2E, OWNER } from "./credentials";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await expect(page).not.toHaveURL(/\/login/);
}

test("owner creates, edits and cancels a booking and slot conflicts are refused", async ({ page }) => {
  const court = `Quadra Reservas ${Date.now()}`;
  const phone = `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
  await signIn(page, OWNER.email, OWNER.password);

  await page.goto("/courts/new");
  await page.fill('input[name="name"]', court);
  await page.fill('input[name="sportType"]', "futsal");
  await page.fill('input[name="hourlyPrice"]', "100");
  await page.getByRole("button", { name: "Criar quadra" }).click();
  await expect(page.getByText("Quadra criada.")).toBeVisible();

  const book = async (time: string) => {
    await page.goto("/bookings/new");
    await page.selectOption('select[name="courtId"]', { label: court });
    await page.fill('input[name="date"]', "2031-06-10");
    await page.fill('input[name="time"]', time);
    await page.fill('input[name="customerName"]', "Cliente Teste");
    await page.fill('input[name="customerPhone"]', phone);
    await page.getByRole("button", { name: "Criar reserva" }).click();
  };

  await book("09:00");
  await expect(page.getByText("Reserva criada.")).toBeVisible();
  await expect(page.getByText("Status: Confirmada")).toBeVisible();

  await book("09:30");
  await expect(page.getByText(/Horário indisponível/)).toBeVisible();

  await book("07:00");
  await expect(page.getByText(/Confira os dados/)).toBeVisible();

  await page.goto("/bookings?q=Cliente+Teste&status=CONFIRMED");
  await page.getByRole("link", { name: /10\/06\/2031/ }).first().click();
  await page.fill('input[name="time"]', "15:00");
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Reserva atualizada.")).toBeVisible();
  await expect(page.getByText(/15:00/).first()).toBeVisible();

  await page.fill('input[name="reason"]', "Cliente desistiu");
  await page.getByRole("button", { name: "Cancelar reserva" }).click();
  await page.locator("dialog.confirm").getByRole("button", { name: "Cancelar reserva" }).click();
  await expect(page.getByText("Reserva cancelada.")).toBeVisible();
  await expect(page.getByText("Status: Cancelada")).toBeVisible();
  await expect(page.getByText("Motivo: Cliente desistiu")).toBeVisible();

  await book("15:00");
  await expect(page.getByText("Reserva criada.")).toBeVisible();
});

test("attendant sees bookings and can open the new booking form", async ({ page }) => {
  await signIn(page, E2E.email, E2E.password);
  await page.goto("/bookings");
  await expect(page.getByRole("heading", { name: "Reservas" })).toBeVisible();
  await page.getByRole("link", { name: "Nova reserva" }).click();
  await expect(page).toHaveURL(/\/bookings\/new/);
});
