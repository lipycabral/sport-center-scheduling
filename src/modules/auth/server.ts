import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppError } from "@/shared/errors/app-error";
import { authCookies } from "./cookies";
import type { Tokens } from "./service";
import { ACCESS_COOKIE, authenticate, type AuthContext } from "./session";

export async function setAuthCookies(tokens: Tokens) {
  const jar = await cookies();
  for (const c of authCookies(tokens)) jar.set(c.name, c.value, c.options);
}

export async function clearAuthCookies() {
  const jar = await cookies();
  jar.delete("access_token");
  jar.delete("refresh_token");
}

export async function pageAuth(): Promise<AuthContext> {
  const jar = await cookies();
  try {
    return await authenticate(jar.get(ACCESS_COOKIE)?.value);
  } catch (err) {
    if (err instanceof AppError && err.status === 401) redirect("/login");
    throw err;
  }
}

export const safeNext = (next: unknown) =>
  typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/";
