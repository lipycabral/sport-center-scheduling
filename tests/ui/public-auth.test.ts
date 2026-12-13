import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import LoginPage from "@/app/(auth)/login/page";
import SetPasswordPage from "@/app/(auth)/set-password/page";
import SignupPage from "@/app/(auth)/signup/page";
import VerifyEmailPage from "@/app/(auth)/verify-email/page";
import { forgotPasswordAction, loginAction, logoutAction, setPasswordAction, signupAction, verifyEmailAction } from "@/app/(auth)/actions";
import PlatformPage from "@/app/(platform)/platform/page";
import PlatformLayout from "@/app/(platform)/platform/layout";
import { updateAccountAction } from "@/app/(platform)/platform/actions";
import BookingStatusPage from "@/app/(public)/book/[token]/page";
import { cancelPublicBookingAction, createPublicBookingAction } from "@/app/(public)/book/actions";
import BookPage from "@/app/(public)/book/page";
import { GET as refreshRoute } from "@/app/auth/refresh/route";
import { outbox } from "@/infrastructure/email";
import { prisma } from "@/lib/prisma";
import { createAuthToken } from "@/modules/auth/auth-tokens";
import { proxy } from "@/proxy";
import { PASSWORD, createStaff, emailOf } from "../support/factories";
import { freshIp, signIn } from "../support/session";
import { state, onHost, actAs } from "../support/next-state";
import { form, redirectOf, render } from "../support/ui";
import { DAY, at, phone, scenario, search } from "./scenario";

describe("public booking pages", () => {
  it("lists courts, slots, creates a booking, shows the status link and cancels", async () => {
    const x = await scenario();
    onHost(x.host);
    state.headers.set("x-forwarded-for", freshIp());
    actAs(null);
    expect(await render(BookPage({ searchParams: search() }))).toContain("Quadra Alfa");
    const withCourt = await render(BookPage({ searchParams: search({ courtId: x.court.id, date: DAY }) }));
    expect(withCourt).toContain("10:00");
    expect(await render(BookPage({ searchParams: search({ courtId: x.court.id, date: DAY, startAt: at(`${DAY}T10:00`).toISOString(), error: "CONFLICT" }) }))).toContain("reservado");

    const body = { courtId: x.court.id, date: DAY, startAt: at(`${DAY}T13:00`).toISOString(), name: "Eva Costa", phone: phone(), email: "", consent: "on" };
    const created = await redirectOf(createPublicBookingAction(form(body)));
    expect(created).toMatch(/^\/book\/[0-9a-f]{32}\?ok=created$/);
    const token = created.split("?")[0].split("/")[2];

    expect(await redirectOf(createPublicBookingAction(form({ ...body, consent: "" })))).toContain("error=VALIDATION_ERROR");
    expect(await redirectOf(createPublicBookingAction(form({ ...body, phone: phone() })))).toBe(`/book?${new URLSearchParams({ courtId: x.court.id, date: DAY, error: "CONFLICT" })}`);

    expect(await render(BookingStatusPage({ params: Promise.resolve({ token }), searchParams: search({ ok: "created" }) }))).toContain("Eva Costa");
    expect(await redirectOf(cancelPublicBookingAction(form({ token })))).toBe(`/book/${token}?ok=cancelled`);
    expect(await redirectOf(cancelPublicBookingAction(form({ token })))).toBe(`/book/${token}?error=CONFLICT`);
    expect(await render(BookingStatusPage({ params: Promise.resolve({ token }), searchParams: search({ error: "CONFLICT" }) }))).toContain("Cancelada");
    await expect(BookingStatusPage({ params: Promise.resolve({ token: "0".repeat(32) }), searchParams: search() })).rejects.toThrow("NOT_FOUND");
  });

  it("shows nothing for an unknown host", async () => {
    onHost("unknown.example.com");
    await expect(BookPage({ searchParams: search() })).rejects.toThrow("NOT_FOUND");
  });
});

describe("auth pages and actions", () => {
  it("renders the forms with their messages", async () => {
    expect(await render(LoginPage({ searchParams: search({ error: "UNAUTHORIZED", next: "/bookings", reset: "1", verified: "1" }) }))).toContain("password");
    expect(await render(LoginPage({ searchParams: search() }))).toBeTruthy();
    expect(await render(ForgotPasswordPage({ searchParams: search({ sent: "1" }) }))).toBeTruthy();
    expect(await render(ForgotPasswordPage({ searchParams: search({ error: "RATE_LIMITED" }) }))).toBeTruthy();
    expect(await render(SetPasswordPage({ searchParams: search({ token: "abc", error: "BAD_REQUEST" }) }))).toContain("abc");
    expect(await render(VerifyEmailPage({ searchParams: search({ token: "abc", error: "BAD_REQUEST" }) }))).toContain("abc");
    expect(await render(SignupPage({ searchParams: search() }))).toBeTruthy();
    expect(await render(SignupPage({ searchParams: search({ done: "1" }) }))).toBeTruthy();
    expect(await render(SignupPage({ searchParams: search({ error: "VALIDATION_ERROR" }) }))).toBeTruthy();
  });

  it("logs in, rejects bad credentials, signs out and runs the e-mail flows", async () => {
    const staff = await createStaff();
    state.headers.set("x-forwarded-for", freshIp());
    actAs(null);
    expect(await redirectOf(loginAction(form({ email: staff.user.email, password: "wrong-password-1", next: "/bookings" })))).toBe("/login?error=UNAUTHORIZED&next=%2Fbookings");
    expect(await redirectOf(loginAction(form({ email: "bad", password: "" })))).toContain("error=VALIDATION_ERROR");
    expect(await redirectOf(loginAction(form({ email: staff.user.email, password: PASSWORD, next: "//evil.example" })))).toBe("/");
    expect(state.cookies.get("access_token")).toBeTruthy();
    expect(await redirectOf(logoutAction())).toBe("/login");
    expect(state.cookies.has("access_token")).toBe(false);

    outbox.length = 0;
    expect(await redirectOf(forgotPasswordAction(form({ email: staff.user.email })))).toBe("/forgot-password?sent=1");
    expect(await redirectOf(forgotPasswordAction(form({ email: "bad" })))).toContain("error=VALIDATION_ERROR");
    expect(outbox.some((m) => m.to === staff.user.email)).toBe(true);

    const reset = await createAuthToken(staff.user.id, "PASSWORD_RESET");
    expect(await redirectOf(setPasswordAction(form({ token: reset, password: "short" })))).toContain("error=VALIDATION_ERROR");
    expect(await redirectOf(setPasswordAction(form({ token: reset, password: "a-brand-new-password-9" })))).toBe("/login?reset=1");
    expect(await redirectOf(setPasswordAction(form({ token: reset, password: "a-brand-new-password-9" })))).toContain("error=BAD_REQUEST");

    const verify = await createAuthToken(staff.user.id, "EMAIL_VERIFICATION");
    expect(await redirectOf(verifyEmailAction(form({ token: verify })))).toBe("/login?verified=1");
    expect(await redirectOf(verifyEmailAction(form({ token: verify })))).toContain("error=BAD_REQUEST");

    const email = emailOf();
    const signup = { establishmentName: "Arena Teste", ownerName: "Dono Teste", email, password: "a-strong-password-1", timezone: "America/Manaus" };
    expect(await redirectOf(signupAction(form(signup)))).toBe("/signup?done=1");
    expect(await prisma.user.count({ where: { email } })).toBe(1);
    expect(await redirectOf(signupAction(form({ ...signup, password: "x" })))).toContain("error=VALIDATION_ERROR");
  });

  it("refreshes through the route and clears cookies when it cannot", async () => {
    const staff = await createStaff();
    const { tokens } = await signIn(staff.user.email);
    const call = (cookie: string | null, next = "/bookings", extra: Record<string, string> = {}) =>
      refreshRoute(new NextRequest(`http://localhost:3000/auth/refresh?next=${encodeURIComponent(next)}`, { headers: { ...(cookie ? { cookie } : {}), ...extra } }));
    const ok = await call(`refresh_token=${tokens.refreshToken}`);
    expect(ok.headers.get("location")).toBe("http://localhost:3000/bookings");
    expect(ok.cookies.get("access_token")?.value).toBeTruthy();
    expect((await call(null)).headers.get("location")).toContain("/login?next=%2Fbookings");
    expect((await call(`refresh_token=${tokens.refreshToken}`, "/bookings", { "sec-fetch-site": "cross-site" })).headers.get("location")).toContain("/login");
    const replay = await call(`refresh_token=${tokens.refreshToken}`);
    expect(replay.headers.get("location")).toContain("/login");
    expect(replay.cookies.get("access_token")?.value).toBe("");
  });
});

describe("platform and proxy", () => {
  it("lets a platform admin list and update accounts and keeps everyone else out", async () => {
    const x = await scenario();
    const admin = await prisma.user.create({ data: { name: "P", email: emailOf(), isPlatformAdmin: true, emailVerifiedAt: new Date(), passwordHash: (await prisma.user.findFirstOrThrow({ where: { id: x.owner.user.id } })).passwordHash } });
    const session = await signIn(admin.email);
    actAs(session.cookie);
    expect(await render(PlatformLayout({ children: null }))).toContain("Plataforma");
    expect(await render(PlatformPage({ searchParams: search({ ok: "1" }) }))).toContain(x.owner.tenant.slug);
    expect(await render(PlatformPage({ searchParams: search({ error: "1" }) }))).toBeTruthy();
    const base = { tenantId: x.owner.tenant.id, tenantStatus: "ACTIVE", subscriptionStatus: "ACTIVE", planId: "", validUntil: "2032-01-01", trialEndsAt: "" };
    expect(await redirectOf(updateAccountAction(form(base)))).toBe("/platform?ok=1");
    expect(await redirectOf(updateAccountAction(form({ ...base, tenantStatus: "NOPE" })))).toBe("/platform?error=1");

    actAs(x.owner.cookie);
    expect(await redirectOf(PlatformLayout({ children: null }))).toBe("/");
  });

  it("routes by host and session", async () => {
    const req = (path: string, host: string, cookie?: string) => new NextRequest(`http://${host}${path}`, { headers: { host, ...(cookie ? { cookie } : {}) } });
    const platform = "localhost:3000";
    expect((await proxy(req("/", "arena.example.com"))).headers.get("x-middleware-rewrite")).toContain("/book");
    expect((await proxy(req("/book/abc", "arena.example.com"))).headers.get("x-middleware-next")).toBe("1");
    expect((await proxy(req("/masks.js", "arena.example.com"))).headers.get("x-middleware-next")).toBe("1");
    expect((await proxy(req("/dashboard", "arena.example.com"))).status).toBe(404);
    expect((await proxy(req("/login", platform))).headers.get("x-middleware-next")).toBe("1");
    expect((await proxy(req("/dashboard", platform))).headers.get("location")).toContain("/login?next=%2Fdashboard");
    expect((await proxy(req("/dashboard", platform, "refresh_token=x"))).headers.get("location")).toContain("/auth/refresh?next=%2Fdashboard");
    const staff = await createStaff();
    const { cookie } = await signIn(staff.user.email);
    expect((await proxy(req("/dashboard", platform, cookie))).headers.get("x-middleware-next")).toBe("1");
  });
});
