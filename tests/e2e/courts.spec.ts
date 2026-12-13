import { expect, test, type Page } from "@playwright/test";
import { E2E, OWNER } from "./credentials";

const PNG_1X1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await expect(page).not.toHaveURL(/\/login/);
}

test("owner manages a court end to end", async ({ page }) => {
  const name = `Quadra E2E ${Date.now()}`;
  await signIn(page, OWNER.email, OWNER.password);

  await page.goto("/courts/new");
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="sportType"]', "beach tennis");
  await page.locator('input[name="hourlyPrice"]').pressSequentially("123456");
  await expect(page.locator('input[name="hourlyPrice"]')).toHaveValue("1.234,56");
  await page.fill('input[name="hourlyPrice"]', "120,50");
  await expect(page.locator('input[name="hourlyPrice"]')).toHaveValue("120,50");
  await page.getByRole("button", { name: "Criar quadra" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByText("Quadra criada.")).toBeVisible();

  await page.setInputFiles('input[name="file"]', { name: "court.png", mimeType: "image/png", buffer: PNG_1X1 });
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.getByText("Imagem atualizada.")).toBeVisible();
  await expect(page.locator(`img[alt="${name}"]`)).toHaveAttribute("src", /\/uploads\//);

  await page.uncheck('input[name="available_0"]');
  await page.fill('input[name="open_1"]', "09:00");
  await page.getByRole("button", { name: "Salvar horários" }).click();
  await expect(page.getByText("Horários salvos.")).toBeVisible();
  await expect(page.locator('input[name="available_0"]')).not.toBeChecked();
  await expect(page.locator('input[name="open_1"]')).toHaveValue("09:00");

  await page.fill('input[name="startAt"]', "2031-05-10T10:00");
  await page.fill('input[name="endAt"]', "2031-05-10T12:00");
  await page.getByRole("button", { name: "Bloquear período" }).click();
  await expect(page.getByText("Bloqueio criado.")).toBeVisible();
  await expect(page.getByText("Manutenção").first()).toBeVisible();

  await page.fill('input[name="startAt"]', "2031-05-10T11:00");
  await page.fill('input[name="endAt"]', "2031-05-10T13:00");
  await page.getByRole("button", { name: "Bloquear período" }).click();
  await expect(page.getByText(/bloqueios em conflito/)).toBeVisible();

  await page.getByRole("button", { name: "Remover" }).click();
  await page.locator("dialog.confirm").getByRole("button", { name: "Remover" }).click();
  await expect(page.getByText("Nenhum bloqueio futuro.")).toBeVisible();

  await page.getByRole("button", { name: "Excluir quadra" }).click();
  await page.locator("dialog.confirm").getByRole("button", { name: "Excluir quadra" }).click();
  await expect(page).toHaveURL(/\/courts\?ok=deleted/);
  await expect(page.getByText(name)).toHaveCount(0);
});

test("owner updates establishment settings", async ({ page }) => {
  await signIn(page, OWNER.email, OWNER.password);
  await page.goto("/settings");
  await page.fill('input[name="cancellationNoticeHours"]', "12");
  await page.fill('textarea[name="cancellationPolicy"]', "Cancelar com 12 horas de antecedência.");
  await page.getByRole("button", { name: "Salvar" }).first().click();
  await expect(page.getByText("Salvo.")).toBeVisible();
  await expect(page.locator('input[name="cancellationNoticeHours"]')).toHaveValue("12");
});

test("attendant can see courts but not change them", async ({ page }) => {
  await signIn(page, E2E.email, E2E.password);
  await page.goto("/courts");
  await expect(page.getByRole("heading", { name: "Quadras" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Nova quadra" })).toHaveCount(0);
  await page.goto("/courts/new");
  await expect(page).toHaveURL(/\/courts$/);
  await page.goto("/settings");
  await expect(page).not.toHaveURL(/\/settings/);
});
