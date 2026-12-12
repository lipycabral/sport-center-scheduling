import { ACCESS_TTL_SECONDS, REFRESH_TTL_SECONDS } from "@/infrastructure/security/jwt";
import { env } from "@/lib/env";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "./session";
import type { Tokens } from "./service";

const base = () => ({ httpOnly: true, secure: env().NODE_ENV === "production", sameSite: "lax" as const, path: "/" });

export const accessCookie = (value: string) => ({
  name: ACCESS_COOKIE,
  value,
  options: { ...base(), maxAge: ACCESS_TTL_SECONDS },
});
export const refreshCookie = (value: string) => ({
  name: REFRESH_COOKIE,
  value,
  options: { ...base(), maxAge: REFRESH_TTL_SECONDS },
});

export function authCookies(tokens: Tokens) {
  return [accessCookie(tokens.accessToken), refreshCookie(tokens.refreshToken)];
}

export const clearedCookies = () => [
  { name: ACCESS_COOKIE, value: "", options: { ...base(), maxAge: 0 } },
  { name: REFRESH_COOKIE, value: "", options: { ...base(), maxAge: 0 } },
];

type Cookie = { name: string; value: string; options: ReturnType<typeof base> & { maxAge: number } };

export function serializeCookie({ name, value, options: o }: Cookie) {
  return [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${o.path}`,
    `Max-Age=${o.maxAge}`,
    "HttpOnly",
    "SameSite=Lax",
    o.secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function withCookies(res: Response, cookies: Cookie[]) {
  for (const c of cookies) res.headers.append("Set-Cookie", serializeCookie(c));
  return res;
}
