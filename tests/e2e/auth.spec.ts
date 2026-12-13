import { expect, test } from "@playwright/test";
import { E2E, OWNER, PLATFORM } from "./credentials";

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

async function signIn(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/login");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await expect(page).not.toHaveURL(/\/login/);
}

test("signup shows the confirmation step", async ({ page }) => {
  await page.goto("/signup");
  await page.fill('input[name="establishmentName"]', `Arena ${Date.now()}`);
  await page.fill('input[name="ownerName"]', "Dono Teste");
  await page.fill('input[name="email"]', `signup-${Date.now()}@example.test`);
  await page.fill('input[name="password"]', "a-strong-password-1");
  await page.click('button[type="submit"]');
  await expect(page.getByText("Enviamos um e-mail para confirmar")).toBeVisible();
});

test("platform admin lands on the platform panel and tenant users cannot open it", async ({ page }) => {
  await signIn(page, PLATFORM.email, PLATFORM.password);
  await expect(page).toHaveURL(/\/platform/);
  await expect(page.getByRole("heading", { name: /Estabelecimentos/ })).toBeVisible();
  await page.getByRole("button", { name: "Sair" }).click();

  await signIn(page, E2E.email, E2E.password);
  await page.goto("/platform");
  await expect(page).not.toHaveURL(/\/platform/);
});

test("owner adds, verifies and removes the booking domain", async ({ page }) => {
  await signIn(page, OWNER.email, OWNER.password);
  await page.goto("/settings");
  await page.fill('input[name="domain"]', "owner-e2e.example.com");
  await page.getByRole("button", { name: "Adicionar" }).click();
  await expect(page.getByText("Aguardando configuração do DNS")).toBeVisible();
  await page.getByRole("button", { name: "Verificar agora" }).click();
  await expect(page.getByText(/: Ativo$/)).toBeVisible();
  await page.getByRole("button", { name: "Remover" }).click();
  await page.locator("dialog.confirm").getByRole("button", { name: "Remover domínio" }).click();
  await expect(page.getByPlaceholder("agenda.suaarena.com.br")).toBeVisible();
});

test("the tenant domain serves only the public page", async ({ request }) => {
  const base = `http://${E2E.host}`;
  const page = await request.get(`${base}/book`);
  expect(page.status()).toBe(200);
  expect(await page.text()).toContain(E2E.tenantName);
  expect((await request.get(`${base}/`)).status()).toBe(200);
  expect((await request.get(`${base}/login`)).status()).toBe(404);
  expect((await request.get(`${base}/dashboard`, { maxRedirects: 0 })).status()).toBe(404);
  expect((await request.get(`${base}/api/v1/auth/me`)).status()).toBe(404);
});
