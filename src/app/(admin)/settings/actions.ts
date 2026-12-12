"use server";

import { redirect } from "next/navigation";
import { addDomain, refreshDomain, removeDomain } from "@/modules/domains/service";
import { pageAuth } from "@/modules/auth/server";
import { requireWrite } from "@/modules/auth/session";
import { AppError } from "@/shared/errors/app-error";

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
