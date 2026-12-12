import { beforeEach, describe, expect, it } from "vitest";
import { POST as signupRoute } from "@/app/api/v1/auth/signup/route";
import { outbox } from "@/infrastructure/email";
import { prisma } from "@/lib/prisma";
import { login, verifyEmail } from "@/modules/auth/service";
import { registerTenant } from "@/modules/tenants/signup";
import { emailOf } from "../support/factories";

const ip = () => ({ ip: `10.3.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
const input = (over: Record<string, unknown> = {}) => ({
  establishmentName: "Arena Boca do Acre",
  ownerName: "Dono",
  email: emailOf(),
  password: "a-strong-password-1",
  timezone: "America/Manaus",
  ...over,
});

beforeEach(() => {
  outbox.length = 0;
});

describe("registerTenant", () => {
  it("creates tenant, trial, roles and an unverified owner, then lets the owner confirm and sign in", async () => {
    const data = input();
    await expect(registerTenant(data, ip())).resolves.toEqual({ created: true });

    const owner = await prisma.user.findUniqueOrThrow({
      where: { email: data.email },
      include: { role: true, tenant: { include: { subscription: true, settings: true } } },
    });
    expect(owner.role?.systemKey).toBe("SUPER_ADMIN");
    expect(owner.emailVerifiedAt).toBeNull();
    expect(owner.tenant?.timezone).toBe("America/Manaus");
    expect(owner.tenant?.subscription?.status).toBe("TRIALING");
    expect(owner.tenant?.settings).not.toBeNull();

    await expect(login(data.email, data.password, ip())).rejects.toMatchObject({ status: 403 });
    expect(outbox).toHaveLength(1);
    const token = new URL(outbox[0].text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
    await verifyEmail(token);
    await expect(login(data.email, data.password, ip())).resolves.toBeTruthy();
  });

  it("does not reveal or touch an existing account", async () => {
    const data = input();
    await registerTenant(data, ip());
    outbox.length = 0;
    await expect(registerTenant(input({ email: data.email, establishmentName: "Other" }), ip())).resolves.toEqual({ created: false });
    expect(await prisma.tenant.count({ where: { name: "Other" } })).toBe(0);
    expect(outbox).toHaveLength(0);
  });

  it("gives colliding establishment names distinct slugs", async () => {
    await registerTenant(input({ establishmentName: "Mesmo Nome Ltda" }), ip());
    await registerTenant(input({ establishmentName: "Mesmo Nome Ltda" }), ip());
    const rows = await prisma.tenant.findMany({ where: { name: "Mesmo Nome Ltda" } });
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(new Set(rows.map((r) => r.slug)).size).toBe(rows.length);
  });

  it("rejects bad input and creates nothing", async () => {
    const name = `Bad ${Math.random()}`;
    for (const bad of [{ password: "short" }, { timezone: "Mars/Base" }, { timezone: "UTC" }, { email: "nope" }, { establishmentName: "x" }]) {
      await expect(registerTenant(input({ establishmentName: name, ...bad }), ip())).rejects.toThrow();
    }
    expect(await prisma.tenant.count({ where: { name } })).toBe(0);
  });

  it("rate limits signups per IP", async () => {
    const same = ip();
    for (let i = 0; i < 5; i++) await registerTenant(input(), same);
    await expect(registerTenant(input(), same)).rejects.toMatchObject({ status: 429 });
  });

  it("is reachable through the REST route", async () => {
    const res = await signupRoute(
      new Request("http://localhost:3000/api/v1/auth/signup", {
        method: "POST",
        headers: { host: "localhost:3000", "x-forwarded-for": ip().ip },
        body: JSON.stringify(input()),
      }),
      undefined,
    );
    expect(res.status).toBe(202);
  });
});
