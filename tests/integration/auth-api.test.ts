import { describe, expect, it } from "vitest";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as logout } from "@/app/api/v1/auth/logout/route";
import { POST as refresh } from "@/app/api/v1/auth/refresh/route";
import { GET as me } from "@/app/api/v1/auth/me/route";
import { PASSWORD, createStaff } from "../support/factories";

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost:3000${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost:3000", "x-forwarded-for": `10.2.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`, ...headers },
    body: JSON.stringify(body),
  });

const cookiesOf = (res: Response) =>
  res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

describe("auth API", () => {
  it("logs in with HttpOnly cookies, serves /me, refreshes and logs out", async () => {
    const { user } = await createStaff({ role: "ATTENDANT" });
    const res = await login(post("/api/v1/auth/login", { email: user.email.toUpperCase(), password: PASSWORD }), undefined);
    expect(res.status).toBe(200);
    const setCookie = res.headers.getSetCookie();
    expect(setCookie).toHaveLength(2);
    for (const c of setCookie) expect(c).toMatch(/HttpOnly.*SameSite=Lax|SameSite=Lax.*HttpOnly/);
    expect(JSON.stringify(await res.json())).not.toMatch(/accessToken|refreshToken|eyJ/);

    const cookie = cookiesOf(res);
    const meRes = await me(new Request("http://localhost:3000/api/v1/auth/me", { headers: { cookie } }), undefined);
    const profile = (await meRes.json()).data;
    expect(profile.email).toBe(user.email);
    expect(profile.permissions).toContain("bookings.create");
    expect(profile.permissions).not.toContain("finance.view");

    const refreshed = await refresh(post("/api/v1/auth/refresh", {}, { cookie }), undefined);
    expect(refreshed.status).toBe(200);
    const stale = await refresh(post("/api/v1/auth/refresh", {}, { cookie }), undefined);
    expect(stale.status).toBe(401);
    expect(stale.headers.getSetCookie().join()).toContain("Max-Age=0");

    const out = await logout(post("/api/v1/auth/logout", {}, { cookie: cookiesOf(refreshed) }), undefined);
    expect(out.status).toBe(200);
    expect(out.headers.getSetCookie().join()).toContain("Max-Age=0");
  });

  it("answers 401 without a cookie and 422 for a malformed body", async () => {
    expect((await me(new Request("http://localhost:3000/api/v1/auth/me"), undefined)).status).toBe(401);
    expect((await login(post("/api/v1/auth/login", { email: "nope" }), undefined)).status).toBe(422);
  });

  it("refuses cross-origin POSTs", async () => {
    const res = await login(post("/api/v1/auth/login", { email: "a@b.co", password: "x" }, { origin: "https://evil.example" }), undefined);
    expect(res.status).toBe(403);
  });
});
