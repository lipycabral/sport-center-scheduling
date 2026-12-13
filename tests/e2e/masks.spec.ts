import { expect, test } from "@playwright/test";
import { E2E } from "./credentials";

test("the public booking phone field formats as the visitor types", async ({ page }) => {
  await page.goto(`http://${E2E.host}/book`);
  await page.getByRole("link", { name: /Quadra Pública/ }).click();
  await page.fill('input[name="date"]', "2031-03-10");
  await page.getByRole("button", { name: "Ver horários" }).click();
  await page.getByRole("link", { name: /^10:00/ }).click();

  const phone = page.locator('input[name="phone"]');
  await phone.pressSequentially("68999990001");
  await expect(phone).toHaveValue("(68) 99999-0001");
  await phone.fill("");
  await phone.pressSequentially("6832241234");
  await expect(phone).toHaveValue("(68) 3224-1234");
});
