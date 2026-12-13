import { expect, test } from "@playwright/test";
import { E2E } from "./credentials";

const BASE = `http://${E2E.host}`;

test("a visitor books a slot on the tenant domain, sees the status link and cancels", async ({ page }) => {
  const phone = `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
  const date = `2031-${String(1 + Math.floor(Math.random() * 12)).padStart(2, "0")}-${String(1 + Math.floor(Math.random() * 28)).padStart(2, "0")}`;

  await page.goto(`${BASE}/book`);
  await expect(page.getByRole("heading", { name: E2E.tenantName })).toBeVisible();
  await page.getByRole("link", { name: /Quadra Pública/ }).click();

  await page.fill('input[name="date"]', date);
  await page.getByRole("button", { name: "Ver horários" }).click();
  await page.getByRole("link", { name: /^10:00/ }).click();

  await page.fill('input[name="name"]', "Visitante Teste");
  await page.fill('input[name="phone"]', phone);
  await page.check('input[name="consent"]');
  await page.getByRole("button", { name: "Confirmar reserva" }).click();

  await expect(page.getByText(/Reserva confirmada/)).toBeVisible();
  await expect(page).toHaveURL(/\/book\/[0-9a-f]{32}/);
  await expect(page.getByText("Visitante Teste")).toBeVisible();
  await expect(page.getByText("Confirmada", { exact: true })).toBeVisible();

  const share = new URL((await page.getByRole("link", { name: "Compartilhar no WhatsApp" }).getAttribute("href"))!);
  expect(share.origin + share.pathname).toBe("https://wa.me/");
  const text = share.searchParams.get("text")!;
  expect(text).toContain("Visitante Teste".length ? "Quadra Pública" : "");
  expect(text).toMatch(/Consulte ou cancele: http:\/\/e2e\.localhost:3000\/book\/[0-9a-f]{32}/);

  await page.getByRole("button", { name: "Cancelar reserva" }).click();
  await page.locator("dialog.confirm").getByRole("button", { name: "Cancelar reserva" }).click();
  await expect(page.getByText("Reserva cancelada.")).toBeVisible();
  await expect(page.getByText("Cancelada", { exact: true })).toBeVisible();

});

test("the public booking page of a malformed token is a 404", async ({ request }) => {
  expect((await request.get(`${BASE}/book/not-a-token`)).status()).toBe(404);
});

test("a visitor books a weekly recurrence and reaches each booking from the series page", async ({ page }) => {
  const phone = `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
  const date = `2032-${String(1 + Math.floor(Math.random() * 12)).padStart(2, "0")}-${String(1 + Math.floor(Math.random() * 28)).padStart(2, "0")}`;

  await page.goto(`${BASE}/book`);
  await page.getByRole("link", { name: /Quadra Pública/ }).click();
  await page.fill('input[name="date"]', date);
  await page.getByRole("button", { name: "Ver horários" }).click();
  await expect(page).toHaveURL(new RegExp(`date=${date}`));
  await page.getByLabel("Repetir").selectOption("WEEKLY");
  await page.getByLabel("Quantas vezes além da primeira").selectOption("2");
  await expect(page.getByText(/por mais 2 semanas \(3 reservas no total\)/)).toBeVisible();
  await page.getByRole("link", { name: /^11:00/ }).click();

  await expect(page.getByText(/Reserva recorrente\./)).toBeVisible();
  await expect(page.getByText(/às 11:00, por mais 2 semanas/)).toBeVisible();
  await page.fill('input[name="name"]', "Visitante Fixo");
  await page.fill('input[name="phone"]', phone);
  await page.check('input[name="consent"]');
  await page.getByRole("button", { name: "Confirmar reserva" }).click();

  await expect(page).toHaveURL(/\/book\/series\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: "Suas reservas recorrentes" })).toBeVisible();
  await expect(page.getByText(/reservas? confirmadas?!/)).toBeVisible();
  await expect(page.getByRole("list").getByRole("link")).not.toHaveCount(0);

  await page.getByRole("list").getByRole("link").first().click();
  await expect(page).toHaveURL(/\/book\/[0-9a-f]{32}/);
  await expect(page.getByText("Visitante Fixo")).toBeVisible();
});
