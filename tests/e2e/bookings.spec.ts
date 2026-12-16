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

  const open = async (date: string) => {
    await page.goto(`/bookings/new?date=${date}`);
    await page.getByLabel("Quadra").selectOption({ label: court });
    await expect(page).toHaveURL(/courtId=/);
  };
  const slot = (time: string) => page.locator("[data-slots] .slot", { hasText: time });

  await open("2031-06-10");
  await slot("09:00").click();
  await slot("10:00").click();
  await expect(page.locator("[data-slots-summary]")).toContainText("09:00 às 11:00 (120 min)");
  await page.getByRole("button", { name: "Cadastrar novo cliente" }).click();
  await page.fill('input[name="customerName"]', "Cliente Teste");
  await page.fill('input[name="customerPhone"]', phone);
  await page.getByRole("button", { name: "Criar reserva" }).click();
  await expect(page.getByText("Reserva criada.")).toBeVisible();
  await expect(page.getByText("Status: Confirmada")).toBeVisible();

  await open("2031-06-10");
  await expect(slot("09:00")).toBeDisabled();
  await expect(slot("10:00")).toBeDisabled();
  await expect(slot("11:00")).toBeEnabled();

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

  await open("2031-06-10");
  await slot("15:00").click();
  await page.fill("[data-customer-q]", "Cliente Teste");
  await page.getByRole("button", { name: /Cliente Teste/ }).first().click();
  await page.getByRole("button", { name: "Criar reserva" }).click();
  await expect(page.getByText("Reserva criada.")).toBeVisible();
});

test("attendant sees bookings and can open the new booking form", async ({ page }) => {
  await signIn(page, E2E.email, E2E.password);
  await page.goto("/bookings");
  await expect(page.getByRole("heading", { name: "Reservas" })).toBeVisible();
  await page.getByRole("link", { name: "Nova reserva" }).click();
  await expect(page).toHaveURL(/\/bookings\/new/);
});

test("recurring monthly booking on a 5th Thursday reports the months without that date and books the others", async ({ page }) => {
  const court = `Quadra Recorrente ${Date.now()}`;
  const phone = `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
  await signIn(page, OWNER.email, OWNER.password);

  await page.goto("/courts/new");
  await page.fill('input[name="name"]', court);
  await page.fill('input[name="sportType"]', "futsal");
  await page.fill('input[name="hourlyPrice"]', "100");
  await page.getByRole("button", { name: "Criar quadra" }).click();
  await expect(page.getByText("Quadra criada.")).toBeVisible();

  await page.goto("/bookings/new?date=2031-05-29");
  await page.getByLabel("Quadra").selectOption({ label: court });
  await expect(page).toHaveURL(/courtId=/);
  await page.locator("[data-slots] .slot", { hasText: "19:00" }).click();
  await page.selectOption('select[name="recurrence"]', "MONTHLY");
  await page.fill('input[name="repeats"]', "3");
  await expect(page.getByText(/Todo mês na 5ª quinta-feira do mês às 19:00, por mais 3 meses \(4 reservas no total\)/)).toBeVisible();
  await page.getByRole("button", { name: "Cadastrar novo cliente" }).click();
  await page.fill('input[name="customerName"]', "Cliente Fixo");
  await page.fill('input[name="customerPhone"]', phone);
  await page.getByRole("button", { name: "Criar reserva" }).click();

  await expect(page).toHaveURL(/\/bookings\/series\//);
  await expect(page.getByText("2 reservas criadas.")).toBeVisible();
  await expect(page.getByText("2 datas não foram reservadas")).toBeVisible();
  await expect(page.getByText(/junho de 2031: não tem a 5ª quinta-feira do mês/)).toBeVisible();
  await expect(page.getByText(/agosto de 2031: não tem a 5ª quinta-feira do mês/)).toBeVisible();
  await expect(page.getByRole("link", { name: /29\/05\/2031/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /31\/07\/2031/ })).toBeVisible();
});
