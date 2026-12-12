import { beforeEach, describe, expect, it } from "vitest";
import { GET as dailyJob } from "@/app/api/v1/jobs/daily/route";
import { GET as domainsJob } from "@/app/api/v1/jobs/domains/route";
import { outbox } from "@/infrastructure/email";
import { prisma } from "@/lib/prisma";
import { login } from "@/modules/auth/service";
import { authenticate, requirePermission, requireWrite } from "@/modules/auth/session";
import { updateAccount } from "@/modules/subscriptions/admin";
import { sendSubscriptionNotices } from "@/modules/subscriptions/notices";
import { PASSWORD, createStaff, emailOf } from "../support/factories";

const day = 86_400_000;
const ip = () => ({ ip: `10.5.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });
const ctxOf = async (userEmail: string) => authenticate((await login(userEmail, PASSWORD, ip())).tokens.accessToken);
const setTrialEnd = (tenantId: string, offsetDays: number) =>
  prisma.tenantSubscription.update({ where: { tenantId }, data: { trialEndsAt: new Date(Date.now() + offsetDays * day) } });

beforeEach(() => {
  outbox.length = 0;
});

describe("read only enforcement", () => {
  it("allows reads and blocks writes once the grace period is over", async () => {
    const { tenant, user } = await createStaff();
    expect(requireWrite(await ctxOf(user.email), "bookings.create").tenantId).toBe(tenant.id);

    await setTrialEnd(tenant.id, -3);
    const grace = await ctxOf(user.email);
    expect(grace.access?.phase).toBe("GRACE");
    expect(() => requireWrite(grace, "bookings.create")).not.toThrow();

    await setTrialEnd(tenant.id, -10);
    const readOnly = await ctxOf(user.email);
    expect(readOnly.access?.phase).toBe("READ_ONLY");
    expect(() => requirePermission(readOnly, "bookings.view")).not.toThrow();
    expect(() => requireWrite(readOnly, "bookings.create")).toThrowError(/read-only/);
  });

  it("platform release reopens access immediately", async () => {
    const { tenant, user } = await createStaff();
    await setTrialEnd(tenant.id, -10);
    const admin = await prisma.user.create({
      data: { name: "P", email: emailOf(), isPlatformAdmin: true, emailVerifiedAt: new Date() },
    });
    const adminCtx = { userId: admin.id, name: "P", email: admin.email, tenantId: null, timezone: null, isPlatformAdmin: true, permissions: new Set<string>(), access: null };

    await updateAccount(adminCtx, {
      tenantId: tenant.id,
      tenantStatus: "ACTIVE",
      subscriptionStatus: "ACTIVE",
      planId: "",
      validUntil: "2099-01-01",
      trialEndsAt: "",
    });
    const ctx = await ctxOf(user.email);
    expect(ctx.access?.phase).toBe("ACTIVE");
    expect(() => requireWrite(ctx, "bookings.create")).not.toThrow();
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { tenantId: tenant.id, action: "subscription.updated" } });
    expect(audit.userId).toBe(admin.id);
  });

  it("refuses account updates from anyone but a platform admin", async () => {
    const { tenant, user } = await createStaff();
    await expect(
      updateAccount(await ctxOf(user.email), { tenantId: tenant.id, tenantStatus: "ACTIVE", subscriptionStatus: "ACTIVE", planId: "", validUntil: "", trialEndsAt: "" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("a suspended tenant cannot sign in", async () => {
    const { tenant, user } = await createStaff();
    await prisma.tenant.update({ where: { id: tenant.id }, data: { status: "SUSPENDED" } });
    await expect(login(user.email, PASSWORD, ip())).rejects.toMatchObject({ status: 403 });
  });
});

describe("subscription notices", () => {
  it("warns once as the trial ends, again when grace starts and when read only starts", async () => {
    const { tenant, user } = await createStaff();
    const mine = () => outbox.filter((m) => m.to === user.email);

    await setTrialEnd(tenant.id, 10);
    await sendSubscriptionNotices();
    expect(mine()).toHaveLength(0);

    await setTrialEnd(tenant.id, 2);
    await sendSubscriptionNotices();
    await sendSubscriptionNotices();
    expect(mine()).toHaveLength(1);
    expect(mine()[0].subject).toMatch(/termina em breve/);

    await setTrialEnd(tenant.id, -1);
    await sendSubscriptionNotices();
    await sendSubscriptionNotices();
    expect(mine()).toHaveLength(2);
    expect(mine()[1].subject).toMatch(/terminou/);

    await setTrialEnd(tenant.id, -8);
    await sendSubscriptionNotices();
    expect(mine()).toHaveLength(3);
    expect(mine()[2].subject).toMatch(/modo leitura/);
  });
});

describe("job routes", () => {
  const call = (handler: typeof dailyJob, auth?: string) =>
    handler(new Request("http://localhost:3000/api/v1/jobs/x", { headers: auth ? { authorization: auth } : {} }), undefined);

  it("require the cron secret", async () => {
    for (const handler of [dailyJob, domainsJob]) {
      expect((await call(handler)).status).toBe(401);
      expect((await call(handler, "Bearer wrong-secret-0000000")).status).toBe(401);
      expect((await call(handler, "Bearer test-cron-secret-123456")).status).toBe(200);
    }
  });
});
