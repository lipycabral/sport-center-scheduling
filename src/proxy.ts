import { NextResponse, type NextRequest } from "next/server";
import { verifyToken } from "@/infrastructure/security/jwt";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "@/modules/auth/cookie-names";
import { isPlatformHost } from "@/shared/http/host";

const PROTECTED = ["/dashboard", "/calendar", "/bookings", "/courts", "/customers", "/employees", "/reports", "/settings", "/platform"];
const TENANT_HOST_ALLOWED = ["/book", "/uploads", "/masks.js", "/ui.js", "/api/v1/public"];

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (!isPlatformHost(req.headers.get("host"))) {
    if (pathname === "/") return NextResponse.rewrite(new URL("/book", req.url));
    if (TENANT_HOST_ALLOWED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
    return new NextResponse("Not found", { status: 404 });
  }

  const guarded = pathname === "/" || PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!guarded) return NextResponse.next();

  const access = req.cookies.get(ACCESS_COOKIE)?.value;
  if (access && (await verifyToken(access, "access"))) return NextResponse.next();

  const next = encodeURIComponent(pathname + search);
  const target = req.cookies.get(REFRESH_COOKIE) ? `/auth/refresh?next=${next}` : `/login?next=${next}`;
  return NextResponse.redirect(new URL(target, req.url));
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
