import { expect, test } from "@playwright/test";
import { E2E } from "./credentials";

test("cancel asks for confirmation in an own modal and errors show as toast", async ({ page }) => {
  const dialogs: string[] = [];
  page.on("dialog", (d) => { dialogs.push(d.type()); void d.dismiss(); });
  await page.goto(`http://${E2E.host}/book`);
  await page.getByRole("link", { name: /Quadra Pública/ }).click();
  await page.fill('input[name="date"]', `2032-${String(1 + Math.floor(Math.random() * 12)).padStart(2, "0")}-${String(1 + Math.floor(Math.random() * 28)).padStart(2, "0")}`);
  await page.getByRole("button", { name: "Ver horários" }).click();
  await page.getByRole("link", { name: /^10:00/ }).click();
  await page.fill('input[name="name"]', "Toast Teste");
  await page.fill('input[name="phone"]', `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`);
  await page.check('input[name="consent"]');
  await page.getByRole("button", { name: "Confirmar reserva" }).click();
  await expect(page.locator(".toast-inline", { hasText: "Reserva confirmada" })).toBeVisible();

  await page.getByRole("button", { name: "Cancelar reserva" }).click();
  const modal = page.locator("dialog.confirm");
  await expect(modal).toBeVisible();
  await modal.getByRole("button", { name: "Voltar" }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByText("Reserva cancelada.")).toHaveCount(0);

  await page.getByRole("button", { name: "Cancelar reserva" }).click();
  await page.locator("dialog.confirm").getByRole("button", { name: "Cancelar reserva" }).click();
  await expect(page.locator(".toast-inline", { hasText: "Reserva cancelada." })).toBeVisible();
  expect(dialogs).toEqual([]);
});

test("a failed login shows an error toast", async ({ page }) => {
  await page.goto("/login");
  await page.fill('input[name="email"]', "nobody@example.com");
  await page.fill('input[name="password"]', "wrong-password-123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator(".toast-error")).toBeVisible();
});
