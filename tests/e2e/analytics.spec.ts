import { expect, test, type Page } from "@playwright/test";
import { E2E, OWNER } from "./credentials";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await expect(page).not.toHaveURL(/\/login/);
}

test("owner sees the dashboard KPIs, charts and money figures, and filters the period", async ({ page }) => {
  await signIn(page, OWNER.email, OWNER.password);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  for (const label of ["Reservas de hoje", "Taxa de ocupação", "Receita realizada", "Receita prevista", "Cancelamentos", "Clientes"]) {
    await expect(page.getByRole("main").getByText(label, { exact: true })).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Reservas por dia" })).toBeVisible();

  await page.selectOption('select[name="range"]', "custom");
  await page.fill('input[name="from"]', "2031-01-01");
  await page.fill('input[name="to"]', "2031-01-10");
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(page.getByText("Período: 01/01/2031 a 10/01/2031")).toBeVisible();

  await page.goto("/dashboard?range=custom&from=2031-02-01&to=2031-01-01");
  await expect(page.getByText(/Período inválido/)).toBeVisible();
});

test("owner opens a report and the CSV export responds with a spreadsheet file", async ({ page }) => {
  await signIn(page, OWNER.email, OWNER.password);
  await page.goto("/reports?type=by-court&range=30d");
  await expect(page.getByRole("heading", { name: "Reservas por quadra" })).toBeVisible();
  await page.getByRole("link", { name: "Cancelamentos" }).click();
  await expect(page.getByRole("heading", { name: "Cancelamentos" })).toBeVisible();

  const href = await page.getByRole("link", { name: "Exportar CSV" }).getAttribute("href");
  const res = await page.request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/csv");
  expect(await res.text()).toContain("Início;Quadra;Cliente;Tardio;Motivo");
});

test("attendant cannot open the dashboard or reports", async ({ page }) => {
  await signIn(page, E2E.email, E2E.password);
  await page.goto("/dashboard");
  await expect(page).not.toHaveURL(/\/dashboard/);
  await page.goto("/reports");
  await expect(page).not.toHaveURL(/\/reports/);
});
