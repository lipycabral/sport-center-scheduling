import { NextResponse, type NextRequest } from "next/server";
import { verifyToken } from "@/infrastructure/security/jwt";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/modules/auth/session";

export async function proxy(req: NextRequest) {
  const access = req.cookies.get(ACCESS_COOKIE)?.value;
  if (access && (await verifyToken(access, "access"))) return NextResponse.next();

  const next = encodeURIComponent(req.nextUrl.pathname + req.nextUrl.search);
  const target = req.cookies.get(REFRESH_COOKIE) ? `/auth/refresh?next=${next}` : `/login?next=${next}`;
  return NextResponse.redirect(new URL(target, req.url));
}

export const config = {
  matcher: ["/", "/dashboard/:path*", "/calendar/:path*", "/bookings/:path*", "/courts/:path*", "/customers/:path*", "/employees/:path*", "/reports/:path*", "/settings/:path*"],
};
