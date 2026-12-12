"use server";

import { runAction } from "@/modules/auth/action";
import { anonymizeCustomer, createCustomer, updateCustomer } from "@/modules/customers/service";
import { parseId } from "@/shared/utils/ids";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");
const person = (form: FormData) => ({ name: text(form, "name"), phone: text(form, "phone"), email: text(form, "email") });

export async function createCustomerAction(form: FormData) {
  await runAction(["customers.create"], (ctx) => createCustomer(ctx, person(form)), (c) => `/customers/${c.id}?ok=created`, (err) => `/customers?error=${err.code}`);
}

export async function updateCustomerAction(form: FormData) {
  const id = parseId(text(form, "id"));
  await runAction(["customers.update"], (ctx) => updateCustomer(ctx, id, person(form)), () => `/customers/${id}?ok=updated`, (err) => `/customers/${id}?error=${err.code}`);
}

export async function anonymizeCustomerAction(form: FormData) {
  const id = parseId(text(form, "id"));
  await runAction(["customers.anonymize"], (ctx) => anonymizeCustomer(ctx, id), () => `/customers/${id}?ok=anonymized`, (err) => `/customers/${id}?error=${err.code}`);
}
