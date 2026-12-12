"use server";

import { redirect } from "next/navigation";
import { addDomain, refreshDomain, removeDomain } from "@/modules/domains/service";
import { pageAuth } from "@/modules/auth/server";
import { requireWrite } from "@/modules/auth/session";
import { AppError } from "@/shared/errors/app-error";
import { runAction } from "@/modules/auth/action";
import { setLogo, updateSettings } from "@/modules/tenants/settings";

async function guarded(fn: (tenantId: string, userId: string) => Promise<void>, okMessage: string) {
  const auth = await pageAuth();
  let target = `/settings?ok=${okMessage}`;
  try {
    const ctx = requireWrite(auth, "settings.manage");
    await fn(ctx.tenantId, ctx.userId);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    target = `/settings?error=${err.code}`;
  }
  redirect(target);
}

export async function addDomainAction(form: FormData) {
  await guarded(async (tenantId, userId) => void (await addDomain(tenantId, String(form.get("domain") ?? ""), userId)), "added");
}

export async function verifyDomainAction() {
  await guarded(async (tenantId) => void (await refreshDomain(tenantId)), "checked");
}

export async function removeDomainAction() {
  await guarded((tenantId, userId) => removeDomain(tenantId, userId), "removed");
}

export async function updateSettingsAction(form: FormData) {
  const fields = Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
  await runAction(["settings.manage"], (ctx) => updateSettings(ctx, fields), () => "/settings?ok=saved", (err) => `/settings?error=${err.code}`);
}

export async function uploadLogoAction(form: FormData) {
  const file = form.get("file");
  await runAction(["settings.manage"], (ctx) => setLogo(ctx, file instanceof Blob ? file : null), () => "/settings?ok=logo", (err) => `/settings?error=${err.code}`);
}
