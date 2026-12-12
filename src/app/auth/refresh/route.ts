import { NextResponse, type NextRequest } from "next/server";
import { authCookies, clearedCookies } from "@/modules/auth/cookies";
import { refresh } from "@/modules/auth/service";
import { REFRESH_COOKIE } from "@/modules/auth/session";
import { safeNext } from "@/modules/auth/server";

export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  const token = req.cookies.get(REFRESH_COOKIE)?.value;
  const failed = () => {
    const res = NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(next)}`, req.url));
    for (const c of clearedCookies()) res.cookies.set(c.name, c.value, c.options);
    return res;
  };
  if (!token || req.headers.get("sec-fetch-site") === "cross-site") return failed();
  try {
    const tokens = await refresh(token, { ip: req.headers.get("x-forwarded-for")?.split(",")[0].trim(), userAgent: req.headers.get("user-agent") ?? undefined });
    const res = NextResponse.redirect(new URL(next, req.url));
    for (const c of authCookies(tokens)) res.cookies.set(c.name, c.value, c.options);
    return res;
  } catch {
    return failed();
  }
}
