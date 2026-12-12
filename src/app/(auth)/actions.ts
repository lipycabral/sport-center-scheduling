"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { forgotPasswordSchema, loginSchema, setPasswordSchema, tokenSchema } from "@/modules/auth/schemas";
import { login, logout, requestPasswordReset, setPassword, verifyEmail } from "@/modules/auth/service";
import { registerTenant } from "@/modules/tenants/signup";
import { clearAuthCookies, safeNext, setAuthCookies } from "@/modules/auth/server";
import { REFRESH_COOKIE } from "@/modules/auth/session";
import { AppError } from "@/shared/errors/app-error";

async function meta() {
  const h = await headers();
  return { ip: h.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown", userAgent: h.get("user-agent") ?? undefined };
}

const field = (form: FormData, name: string) => String(form.get(name) ?? "");

async function run(fn: () => Promise<void>, onError: (code: string) => string, onOk: string): Promise<never> {
  let target = onOk;
  try {
    await fn();
  } catch (err) {
    if (!(err instanceof AppError) && !(err instanceof Error && err.name === "ZodError")) throw err;
    target = onError(err instanceof AppError ? err.code : "VALIDATION_ERROR");
  }
  redirect(target);
}

export async function loginAction(form: FormData) {
  const next = safeNext(field(form, "next"));
  const q = (code: string) => `/login?error=${code}&next=${encodeURIComponent(next)}`;
  await run(
    async () => {
      const parsed = loginSchema.parse({ email: field(form, "email"), password: field(form, "password") });
      const { tokens } = await login(parsed.email, parsed.password, await meta());
      await setAuthCookies(tokens);
    },
    q,
    next,
  );
}

export async function logoutAction() {
  const jar = await cookies();
  await logout(jar.get(REFRESH_COOKIE)?.value);
  await clearAuthCookies();
  redirect("/login");
}

export async function forgotPasswordAction(form: FormData) {
  await run(
    async () => {
      const { email } = forgotPasswordSchema.parse({ email: field(form, "email") });
      await requestPasswordReset(email, await meta());
    },
    (code) => `/forgot-password?error=${code}`,
    "/forgot-password?sent=1",
  );
}

export async function setPasswordAction(form: FormData) {
  const token = field(form, "token");
  await run(
    async () => {
      const parsed = setPasswordSchema.parse({ token, password: field(form, "password") });
      await setPassword(parsed.token, parsed.password);
    },
    (code) => `/set-password?token=${encodeURIComponent(token)}&error=${code}`,
    "/login?reset=1",
  );
}

export async function verifyEmailAction(form: FormData) {
  await run(
    async () => verifyEmail(tokenSchema.parse({ token: field(form, "token") }).token),
    (code) => `/verify-email?error=${code}`,
    "/login?verified=1",
  );
}

export async function signupAction(form: FormData) {
  await run(
    async () => {
      await registerTenant(
        {
          establishmentName: field(form, "establishmentName"),
          ownerName: field(form, "ownerName"),
          email: field(form, "email"),
          password: field(form, "password"),
          timezone: field(form, "timezone"),
        },
        await meta(),
      );
    },
    (code) => `/signup?error=${code}`,
    "/signup?done=1",
  );
}
