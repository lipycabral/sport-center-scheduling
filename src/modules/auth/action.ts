import { redirect } from "next/navigation";
import { AppError } from "@/shared/errors/app-error";
import { pageAuth } from "./server";
import type { PermissionCode } from "./permissions";
import { requireWrite, type TenantContext } from "./session";

export async function runAction<T>(
  codes: PermissionCode[],
  fn: (ctx: TenantContext) => Promise<T>,
  onOk: (result: T, ctx: TenantContext) => string,
  onError: (error: AppError, ctx: TenantContext | null) => string,
): Promise<never> {
  const auth = await pageAuth();
  let target: string;
  let ctx: TenantContext | null = null;
  try {
    ctx = requireWrite(auth, ...codes);
    target = onOk(await fn(ctx), ctx);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    target = onError(err, ctx);
  }
  redirect(target);
}
