import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { tenantDb } from "@/infrastructure/database/tenant-db";
import { signToken } from "@/infrastructure/security/jwt";
import { outbox } from "@/infrastructure/email";
import { prisma } from "@/lib/prisma";
import { login, logout, refresh, requestPasswordReset, resendVerification } from "@/modules/auth/service";
import { addDomain, normalizeDomain, refreshDomain, refreshPendingDomains, removeDomain } from "@/modules/domains/service";
import { getEmployee, inviteEmployee, resendInvite, setEmployeeStatus, updateEmployee } from "@/modules/employees/service";
import { cancelPublicBookingByToken, createPublicBooking, getPublicBookingByToken } from "@/modules/public-booking/service";
import { PASSWORD, createStaff, emailOf } from "../support/factories";
import { freshIp, staffSession } from "../support/session";

describe("tenantDb guards", () => {
  it("scopes every supported operation and refuses cross tenant input", async () => {
    const a = await staffSession();
    const b = await staffSession();
    const db = tenantDb(a.tenant.id);
    expect(() => tenantDb("")).toThrow("requires a tenantId");
    await expect(db.court.findMany({ where: { tenantId: b.tenant.id } })).rejects.toThrow("where.tenantId differs");
    await expect(db.customer.create({ data: { tenantId: b.tenant.id, name: "X", phone: "1", phoneNormalized: "+5568999990001" } as never })).rejects.toThrow("data.tenantId differs");
    await expect(db.customer.create({ data: { tenant: { connect: { id: a.tenant.id } }, name: "X", phone: "1", phoneNormalized: "+5568999990002" } as never })).rejects.toThrow("not the tenant relation");
    await expect(db.customer.updateMany({ data: { tenantId: b.tenant.id } as never })).rejects.toThrow("cannot be changed");
    await expect((db as unknown as { refreshToken: { findMany: () => Promise<unknown> } }).refreshToken.findMany()).rejects.toThrow("cannot access");
    expect(await db.court.findMany()).toEqual([]);

    const id = randomUUID();
    const phone = `+5568${"9" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
    const created = await db.customer.upsert({ where: { id }, create: { id, name: "Up", phone, phoneNormalized: phone } as never, update: { name: "Changed" } });
    expect(created).toMatchObject({ tenantId: a.tenant.id, name: "Up" });
    expect((await db.customer.upsert({ where: { id }, create: { id, name: "Up", phone, phoneNormalized: phone } as never, update: { name: "Changed" } })).name).toBe("Changed");
    await expect(db.customer.upsert({ where: { id }, create: {} as never, update: { tenantId: b.tenant.id } as never })).rejects.toThrow("cannot be changed");
    const many = await db.customer.createMany({ data: [{ name: "M1", phone: "1", phoneNormalized: "+5568999990011" }, { name: "M2", phone: "2", phoneNormalized: "+5568999990012" }] as never });
    expect(many.count).toBe(2);
  });
});

describe("domains edge cases", () => {
  it("normalises, refuses reserved names, and handles missing or taken domains", async () => {
    expect(normalizeDomain(" HTTPS://Arena.Example.com/path?x=1 ")).toBe("arena.example.com");
    for (const bad of ["localhost", "no_dot", "-bad.example.com", "a..b.com", "http://"]) expect(() => normalizeDomain(bad)).toThrow("Invalid domain");

    const a = await staffSession();
    const b = await staffSession();
    await expect(refreshDomain(a.tenant.id)).rejects.toMatchObject({ status: 404 });
    await expect(removeDomain(a.tenant.id)).resolves.toBeUndefined();
    const domain = `${randomUUID().slice(0, 8)}.example.com`;
    await addDomain(a.tenant.id, domain, a.user.id);
    await expect(addDomain(a.tenant.id, `other-${domain}`)).rejects.toMatchObject({ status: 409 });
    await expect(addDomain(b.tenant.id, domain)).rejects.toMatchObject({ status: 409 });
    expect((await refreshDomain(a.tenant.id)).row.status).toBe("ACTIVE");
    const swept = await refreshPendingDomains();
    expect(swept.failed).toEqual([]);
    await removeDomain(a.tenant.id, a.user.id);
    expect(await prisma.tenantDomain.count({ where: { tenantId: a.tenant.id } })).toBe(0);
  });
});

describe("employee edge cases", () => {
  it("handles unknown people, partial edits, repeated status changes and invites", async () => {
    const owner = await staffSession("SUPER_ADMIN");
    const ctx = owner.write("users.create", "users.update", "users.deactivate");
    const unknown = randomUUID();
    await expect(getEmployee(ctx, unknown)).rejects.toMatchObject({ status: 404 });
    await expect(resendInvite(ctx, unknown)).rejects.toMatchObject({ status: 404 });
    await expect(setEmployeeStatus(ctx, unknown, "INACTIVE")).rejects.toMatchObject({ status: 404 });

    const roles = await prisma.role.findMany({ where: { tenantId: owner.tenant.id } });
    const attendant = roles.find((r) => r.systemKey === "ATTENDANT")!;
    const email = emailOf();
    const invited = await inviteEmployee(ctx, { name: "Fulano Teste", email, phone: "", roleId: attendant.id });
    expect(invited).toMatchObject({ invitePending: true, phone: null });
    await expect(inviteEmployee(ctx, { name: "Outro", email, roleId: attendant.id })).rejects.toMatchObject({ status: 409 });
    await expect(inviteEmployee(ctx, { name: "Outro", email: emailOf(), roleId: randomUUID() })).rejects.toMatchObject({ status: 422 });

    const renamed = await updateEmployee(ctx, invited.id, { name: "Fulano Renomeado", phone: "(68) 99999-0000" });
    expect(renamed).toMatchObject({ name: "Fulano Renomeado", phone: "(68) 99999-0000", roleId: attendant.id });
    expect((await updateEmployee(ctx, invited.id, { phone: "" })).phone).toBeNull();
    expect((await updateEmployee(ctx, invited.id, { roleId: attendant.id })).roleId).toBe(attendant.id);
    await expect(updateEmployee(ctx, owner.user.id, { roleId: attendant.id })).rejects.toMatchObject({ status: 403 });

    expect((await setEmployeeStatus(ctx, invited.id, "ACTIVE")).status).toBe("ACTIVE");
    expect((await setEmployeeStatus(ctx, invited.id, "INACTIVE")).status).toBe("INACTIVE");
    expect((await setEmployeeStatus(ctx, invited.id, "INACTIVE")).status).toBe("INACTIVE");
    await prisma.user.update({ where: { id: invited.id }, data: { emailVerifiedAt: new Date() } });
    await expect(resendInvite(ctx, invited.id)).rejects.toMatchObject({ status: 409 });
  });

  it("keeps at least one active Super Admin even when another admin acts", async () => {
    const owner = await staffSession("SUPER_ADMIN");
    const roles = await prisma.role.findMany({ where: { tenantId: owner.tenant.id } });
    const superRole = roles.find((r) => r.systemKey === "SUPER_ADMIN")!;
    const second = await createStaff({ role: "SUPER_ADMIN", tenant: owner.provisioned });
    const ctx = owner.write("users.update", "users.deactivate");
    expect((await setEmployeeStatus(ctx, second.user.id, "INACTIVE")).status).toBe("INACTIVE");
    const intruder = { ...ctx, userId: randomUUID() };
    await expect(setEmployeeStatus(intruder, owner.user.id, "INACTIVE")).rejects.toMatchObject({ status: 409 });
    const attendant = roles.find((r) => r.systemKey === "ATTENDANT")!;
    await expect(updateEmployee(intruder, owner.user.id, { roleId: attendant.id })).rejects.toMatchObject({ status: 409 });
    expect(superRole.id).toBeTruthy();
  });
});

describe("auth edge cases", () => {
  it("refuses refresh tokens that are unknown to the database and tolerates empty logouts", async () => {
    const staff = await createStaff();
    const base = { sub: staff.user.id, tid: staff.tenant.id, plat: false, fam: randomUUID(), jti: randomUUID() };
    await expect(refresh(await signToken(base, "refresh"))).rejects.toMatchObject({ status: 401 });
    await expect(refresh(await signToken({ sub: staff.user.id, tid: null, plat: false }, "refresh"))).rejects.toMatchObject({ status: 401 });
    await expect(refresh("not-a-token")).rejects.toMatchObject({ status: 401 });
    await expect(logout(undefined)).resolves.toBeUndefined();
    await expect(logout(await signToken(base, "refresh"))).resolves.toBeUndefined();
  });

  it("logs in and resets passwords without request metadata and skips verified resends", async () => {
    await prisma.rateLimit.deleteMany({ where: { key: { in: ["login:ip:unknown", "forgot:ip:unknown"] } } });
    const staff = await createStaff();
    expect((await login(staff.user.email, PASSWORD)).user.id).toBe(staff.user.id);
    outbox.length = 0;
    await requestPasswordReset(staff.user.email);
    await requestPasswordReset(emailOf());
    expect(outbox.filter((m) => m.to === staff.user.email)).toHaveLength(1);
    await resendVerification(staff.user.id);
    expect(outbox.filter((m) => m.to === staff.user.email)).toHaveLength(1);
    const pending = await createStaff({ verified: false });
    await resendVerification(pending.user.id);
    expect(outbox.some((m) => m.to === pending.user.email)).toBe(true);
  });
});

describe("public booking edge cases", () => {
  it("answers 404 for malformed or unknown tokens and refuses closed establishments", async () => {
    await expect(getPublicBookingByToken("short")).rejects.toMatchObject({ status: 404 });
    await expect(getPublicBookingByToken("a".repeat(32))).rejects.toMatchObject({ status: 404 });
    await expect(cancelPublicBookingByToken(freshIp(), "b".repeat(32))).rejects.toMatchObject({ status: 404 });

    const s = await staffSession();
    const host = `${randomUUID().slice(0, 8)}.example.com`;
    await prisma.tenantDomain.create({ data: { tenantId: s.tenant.id, domain: host, status: "ACTIVE", verifiedAt: new Date() } });
    await expect(createPublicBooking(host, freshIp(), { courtId: randomUUID(), startAt: new Date().toISOString(), customer: { name: "Maria", phone: "123" } })).rejects.toMatchObject({ status: 422 });
  });
});
