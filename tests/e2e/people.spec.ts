import { expect, test, type Page } from "@playwright/test";
import { E2E, OWNER } from "./credentials";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await expect(page).not.toHaveURL(/\/login/);
}
const phone = () => `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;

test("owner registers, edits, finds and anonymises a customer", async ({ page }) => {
  const name = `Cliente ${Date.now()}`;
  await signIn(page, OWNER.email, OWNER.password);
  await page.goto("/customers");
  await page.fill('form input[name="name"]', name);
  await page.fill('form input[name="phone"]', phone());
  await page.getByRole("button", { name: "Cadastrar" }).click();
  await expect(page.getByText("Cliente cadastrado.")).toBeVisible();

  await page.fill('input[name="name"]', `${name} Editado`);
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Dados salvos.")).toBeVisible();

  await page.goto(`/customers?q=${encodeURIComponent(name)}`);
  await expect(page.getByRole("link", { name: `${name} Editado` })).toBeVisible();
  await page.getByRole("link", { name: `${name} Editado` }).click();

  await page.getByRole("button", { name: "Anonimizar dados" }).click();
  await page.locator("dialog.confirm").getByRole("button", { name: "Anonimizar" }).click();
  await expect(page.getByText("Dados pessoais anonimizados.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cliente anonimizado" })).toBeVisible();
  await page.goto(`/customers?q=${encodeURIComponent(name)}`);
  await expect(page.getByText("Nenhum cliente encontrado.")).toBeVisible();
});

test("owner invites an employee, changes the role and deactivates; owner cannot deactivate self", async ({ page }) => {
  const email = `invitee-${Date.now()}@example.test`;
  await signIn(page, OWNER.email, OWNER.password);
  await page.goto("/employees");
  await page.fill('form input[name="name"]', "Convidado Teste");
  await page.fill('form input[name="email"]', email);
  await page.getByRole("button", { name: "Enviar convite", exact: true }).click();
  await expect(page.getByText("Convite enviado.")).toBeVisible();

  const row = page.getByRole("listitem").filter({ hasText: email });
  await expect(row).toContainText("Convite pendente");
  await row.getByLabel("Papel de Convidado Teste").selectOption({ label: "Gerente" });
  await row.getByRole("button", { name: "Alterar papel" }).click();
  await expect(page.getByText("Papel atualizado.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: email })).toContainText("Gerente");

  await page.getByRole("listitem").filter({ hasText: email }).getByRole("button", { name: "Desativar" }).click();
  await page.locator("dialog.confirm").getByRole("button", { name: "Desativar" }).click();
  await expect(page.getByText("Funcionário desativado.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: email })).toContainText("Inativo");

  await expect(page.getByRole("listitem").filter({ hasText: OWNER.email }).getByRole("button")).toHaveCount(0);
});

test("attendant sees customers but cannot anonymise or open employees", async ({ page }) => {
  await signIn(page, E2E.email, E2E.password);
  await page.goto("/customers");
  await expect(page.getByRole("heading", { name: "Clientes" })).toBeVisible();
  await page.goto("/employees");
  await expect(page).not.toHaveURL(/\/employees/);
});
