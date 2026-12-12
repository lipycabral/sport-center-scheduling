import { describe, expect, it } from "vitest";
import { POST as anonymizeRoute } from "@/app/api/v1/customers/[id]/anonymize/route";
import { GET as customersRoute, POST as createCustomerRoute } from "@/app/api/v1/customers/route";
import { POST as statusRoute } from "@/app/api/v1/employees/[id]/status/route";
import { GET as employeesRoute, POST as inviteRoute } from "@/app/api/v1/employees/route";
import { outbox } from "@/infrastructure/email";
import { prisma } from "@/lib/prisma";
import { authenticate } from "@/modules/auth/session";
import { login, refresh, setPassword } from "@/modules/auth/service";
import { createBooking } from "@/modules/bookings/service";
import { anonymizeCustomer, createCustomer, getCustomer, listCustomers, updateCustomer } from "@/modules/customers/service";
import { createCourt } from "@/modules/courts/service";
import { inviteEmployee, listEmployees, resendInvite, setEmployeeStatus, updateEmployee } from "@/modules/employees/service";
import { findOrCreateCustomer } from "@/modules/customers/resolve";
import { localToUtc } from "@/shared/utils/time";
import { emailOf, PASSWORD } from "../support/factories";
import { apiRequest, freshIp, signIn, staffSession } from "../support/session";

const phone = () => `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
const tokenFrom = (email: string) => decodeURIComponent(outbox.filter((m) => m.to === email).at(-1)!.text.match(/token=([^\s]+)/)![1]);

describe("customers", () => {
  it("creates, normalises the phone, lists with search and refuses duplicates", async () => {
    const s = await staffSession("ATTENDANT");
    const ctx = s.write("customers.create");
    const p = phone();
    const c = await createCustomer(ctx, { name: "Ana Paula", phone: p, email: "ANA@Example.com" });
    expect(c).toMatchObject({ email: "ana@example.com" });
    expect(c.phoneNormalized).toMatch(/^\+5568/);
    await expect(createCustomer(ctx, { name: "Outra Ana", phone: p.replace(/\D/g, "") })).rejects.toMatchObject({ status: 409 });
    await expect(createCustomer(ctx, { name: "Ana", phone: "123" })).rejects.toMatchObject({ status: 422 });
    await createCustomer(ctx, { name: "Bruno Lima", phone: phone() });

    const view = s.write("customers.view");
    expect((await listCustomers(view, {})).total).toBe(2);
    expect((await listCustomers(view, { q: "bruno" })).items.map((i) => i.name)).toEqual(["Bruno Lima"]);
    expect((await listCustomers(view, { q: p.replace(/\D/g, "").slice(-8) })).items[0].name).toBe("Ana Paula");
    expect((await listCustomers(view, { q: "ana@exam" })).total).toBe(1);
  });

  it("updates with audit, blocks phone collisions and stays inside the tenant", async () => {
    const a = await staffSession("MANAGER");
    const b = await staffSession("MANAGER");
    const first = await createCustomer(a.write("customers.create"), { name: "Cliente Um", phone: phone() });
    const second = await createCustomer(a.write("customers.create"), { name: "Cliente Dois", phone: phone() });
    const updated = await updateCustomer(a.write("customers.update"), first.id, { name: "Cliente Novo", phone: first.phone });
    expect(updated.name).toBe("Cliente Novo");
    await expect(updateCustomer(a.write("customers.update"), first.id, { name: "X Y", phone: second.phone })).rejects.toMatchObject({ status: 409 });
    expect(await prisma.auditLog.count({ where: { tenantId: a.tenant.id, action: "customer.updated", entityId: first.id } })).toBe(1);
    await expect(getCustomer(b.write("customers.view"), first.id)).rejects.toMatchObject({ status: 404 });
    await expect(updateCustomer(b.write("customers.update"), first.id, { name: "Hack Er", phone: phone() })).rejects.toMatchObject({ status: 404 });
  });

  it("shows booking history", async () => {
    const s = await staffSession("SUPER_ADMIN");
    const court = await createCourt(s.write("courts.create"), { name: "Quadra", sportType: "futsal", hourlyPrice: "100", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 60, bufferMinutes: 0, status: "ACTIVE" });
    const booking = await createBooking(s.write("bookings.create"), { courtId: court.id, startAt: localToUtc("2031-05-05T09:00", "America/Manaus")!.toISOString(), durationMinutes: 60, customer: { name: "Carla Dias", phone: phone() } });
    const customer = await getCustomer(s.write("customers.view"), booking.customerId);
    expect(customer.bookings.map((b) => b.id)).toEqual([booking.id]);
  });

  it("anonymises personal data, keeps bookings, frees the phone and refuses with upcoming bookings", async () => {
    const s = await staffSession("MANAGER");
    const owner = await staffSession("SUPER_ADMIN", s.provisioned);
    const court = await createCourt(owner.write("courts.create"), { name: "Quadra", sportType: "futsal", hourlyPrice: "100", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 60, bufferMinutes: 0, status: "ACTIVE" });
    const p = phone();
    const customer = await findOrCreateCustomer(s.write("customers.view").db, { name: "Daniel Souza", phone: p, email: "d@example.com" });
    const booking = await createBooking(s.write("bookings.create"), { courtId: court.id, startAt: localToUtc("2031-05-05T09:00", "America/Manaus")!.toISOString(), durationMinutes: 60, customerId: customer.id });
    await expect(anonymizeCustomer(s.write("customers.anonymize"), customer.id)).rejects.toMatchObject({ status: 409 });

    await prisma.booking.update({ where: { id: booking.id }, data: { status: "CANCELLED" } });
    const done = await anonymizeCustomer(s.write("customers.anonymize"), customer.id);
    expect(done).toMatchObject({ name: "Cliente anonimizado", phone: "", email: null });
    expect(done.anonymizedAt).toBeTruthy();
    expect(done.bookings).toHaveLength(1);
    expect((await listCustomers(s.write("customers.view"), {})).total).toBe(0);
    await expect(updateCustomer(s.write("customers.update"), customer.id, { name: "Volta Já", phone: p })).rejects.toMatchObject({ status: 409 });
    await expect(createCustomer(s.write("customers.create"), { name: "Daniel Souza", phone: p })).resolves.toBeTruthy();
    expect(await prisma.auditLog.count({ where: { tenantId: s.tenant.id, action: "customer.anonymized" } })).toBe(1);
  });

  it("limits anonymisation to the permission and serves the REST endpoints", async () => {
    const attendant = await staffSession("ATTENDANT");
    const created = await createCustomerRoute(apiRequest("/api/v1/customers", "POST", attendant.cookie, { name: "Elisa Rocha", phone: phone() }), undefined);
    expect(created.status).toBe(201);
    const id = (await created.json()).data.id;
    expect((await (await customersRoute(apiRequest("/api/v1/customers?q=elisa", "GET", attendant.cookie), undefined)).json()).meta.total).toBe(1);
    const denied = await anonymizeRoute(apiRequest(`/api/v1/customers/${id}/anonymize`, "POST", attendant.cookie, {}), { params: Promise.resolve({ id }) });
    expect(denied.status).toBe(403);
    expect((await customersRoute(apiRequest("/api/v1/customers", "GET", ""), undefined)).status).toBe(401);
  });
});

describe("employees", () => {
  it("invites by e-mail, the invitee sets a password and signs in", async () => {
    const owner = await staffSession("SUPER_ADMIN");
    const email = emailOf();
    const invited = await inviteEmployee(owner.write("users.create"), { name: "Fábio Gomes", email: email.toUpperCase(), roleId: owner.provisioned.roles.ATTENDANT });
    expect(invited).toMatchObject({ email, status: "ACTIVE", invitePending: true });
    expect(JSON.stringify(invited)).not.toMatch(/passwordHash/);
    await expect(login(email, PASSWORD, { ip: freshIp() })).rejects.toMatchObject({ status: 401 });

    await setPassword(tokenFrom(email), PASSWORD);
    const { tokens } = await login(email, PASSWORD, { ip: freshIp() });
    const ctx = await authenticate(tokens.accessToken);
    expect(ctx.tenantId).toBe(owner.tenant.id);
    expect(ctx.permissions.has("bookings.create")).toBe(true);
    expect(ctx.permissions.has("users.create")).toBe(false);
    expect((await listEmployees(owner.write("users.view"))).find((u) => u.email === email)?.invitePending).toBe(false);
  });

  it("refuses duplicate e-mails, foreign roles and roles above the inviter's own permissions", async () => {
    const owner = await staffSession("SUPER_ADMIN");
    const other = await staffSession("SUPER_ADMIN");
    const dup = await inviteEmployee(owner.write("users.create"), { name: "Gabi Neri", email: emailOf(), roleId: owner.provisioned.roles.MANAGER });
    await expect(inviteEmployee(owner.write("users.create"), { name: "Gabi Neri", email: dup.email, roleId: owner.provisioned.roles.MANAGER })).rejects.toMatchObject({ status: 409 });
    await expect(inviteEmployee(owner.write("users.create"), { name: "Gabi Neri", email: other.user.email, roleId: owner.provisioned.roles.MANAGER })).rejects.toMatchObject({ status: 409 });
    await expect(inviteEmployee(owner.write("users.create"), { name: "Hugo Dias", email: emailOf(), roleId: other.provisioned.roles.MANAGER })).rejects.toMatchObject({ status: 422 });
    await expect(inviteEmployee(owner.write("users.create"), { name: "Hugo Dias", email: "not-an-email", roleId: owner.provisioned.roles.MANAGER })).rejects.toMatchObject({ status: 422 });

    const limited = { ...owner.write("users.create"), permissions: new Set(["users.create", "bookings.view"]) };
    await expect(inviteEmployee(limited, { name: "Hugo Dias", email: emailOf(), roleId: owner.provisioned.roles.MANAGER })).rejects.toMatchObject({ status: 403 });
  });

  it("resends the invite only while it is pending", async () => {
    const owner = await staffSession("SUPER_ADMIN");
    const email = emailOf();
    const u = await inviteEmployee(owner.write("users.create"), { name: "Iara Melo", email, roleId: owner.provisioned.roles.ATTENDANT });
    const before = tokenFrom(email);
    await resendInvite(owner.write("users.create"), u.id);
    expect(tokenFrom(email)).not.toBe(before);
    await expect(setPassword(before, PASSWORD)).rejects.toMatchObject({ status: 400 });
    await setPassword(tokenFrom(email), PASSWORD);
    await expect(resendInvite(owner.write("users.create"), u.id)).rejects.toMatchObject({ status: 409 });
  });

  it("deactivation ends sessions immediately and reactivation restores access", async () => {
    const owner = await staffSession("SUPER_ADMIN");
    const worker = await staffSession("ATTENDANT", owner.provisioned);
    expect((await authenticate(worker.tokens.accessToken)).userId).toBe(worker.user.id);

    await setEmployeeStatus(owner.write("users.deactivate"), worker.user.id, "INACTIVE");
    await expect(authenticate(worker.tokens.accessToken)).rejects.toMatchObject({ status: 401 });
    await expect(refresh(worker.tokens.refreshToken)).rejects.toMatchObject({ status: 401 });
    await expect(login(worker.user.email, PASSWORD, { ip: freshIp() })).rejects.toMatchObject({ status: 403 });

    await setEmployeeStatus(owner.write("users.deactivate"), worker.user.id, "ACTIVE");
    const again = await signIn(worker.user.email);
    expect(again.ctx.userId).toBe(worker.user.id);
    expect(await prisma.auditLog.count({ where: { tenantId: owner.tenant.id, action: { in: ["employee.deactivated", "employee.activated"] } } })).toBe(2);
  });

  it("protects the last active Super Admin and self changes", async () => {
    const owner = await staffSession("SUPER_ADMIN");
    await expect(setEmployeeStatus(owner.write("users.deactivate"), owner.user.id, "INACTIVE")).rejects.toMatchObject({ status: 403 });
    await expect(updateEmployee(owner.write("users.update"), owner.user.id, { roleId: owner.provisioned.roles.MANAGER })).rejects.toMatchObject({ status: 403 });

    const second = await staffSession("SUPER_ADMIN", owner.provisioned);
    await updateEmployee(owner.write("users.update"), second.user.id, { roleId: owner.provisioned.roles.MANAGER });
    await expect(updateEmployee(second.write("users.update"), owner.user.id, { roleId: owner.provisioned.roles.MANAGER })).rejects.toMatchObject({ status: 409 });

    const admin = await prisma.user.findUniqueOrThrow({ where: { id: owner.user.id }, include: { role: true } });
    expect(admin.role?.systemKey).toBe("SUPER_ADMIN");
  });

  it("never lets two admins demote each other at the same time", async () => {
    const a = await staffSession("SUPER_ADMIN");
    const b = await staffSession("SUPER_ADMIN", a.provisioned);
    const manager = a.provisioned.roles.MANAGER;
    const results = await Promise.allSettled([
      updateEmployee(a.write("users.update"), b.user.id, { roleId: manager }),
      updateEmployee(b.write("users.update"), a.user.id, { roleId: manager }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.user.count({ where: { tenantId: a.tenant.id, status: "ACTIVE", role: { systemKey: "SUPER_ADMIN" } } })).toBe(1);
  });

  it("keeps employees of other tenants invisible", async () => {
    const a = await staffSession("SUPER_ADMIN");
    const b = await staffSession("SUPER_ADMIN");
    expect((await listEmployees(a.write("users.view"))).map((u) => u.id)).not.toContain(b.user.id);
    await expect(setEmployeeStatus(a.write("users.deactivate"), b.user.id, "INACTIVE")).rejects.toMatchObject({ status: 404 });
    await expect(updateEmployee(a.write("users.update"), b.user.id, { name: "Invasor" })).rejects.toMatchObject({ status: 404 });
  });

  it("serves the REST endpoints with permission checks", async () => {
    const owner = await staffSession("SUPER_ADMIN");
    const attendant = await staffSession("ATTENDANT", owner.provisioned);
    const email = emailOf();
    const res = await inviteRoute(apiRequest("/api/v1/employees", "POST", owner.cookie, { name: "Júlia Reis", email, roleId: owner.provisioned.roles.ATTENDANT }), undefined);
    expect(res.status).toBe(201);
    expect((await inviteRoute(apiRequest("/api/v1/employees", "POST", attendant.cookie, { name: "Júlia Reis", email: emailOf(), roleId: owner.provisioned.roles.ATTENDANT }), undefined)).status).toBe(403);
    expect((await employeesRoute(apiRequest("/api/v1/employees", "GET", attendant.cookie), undefined)).status).toBe(403);

    const id = (await res.json()).data.id;
    const off = await statusRoute(apiRequest(`/api/v1/employees/${id}/status`, "POST", owner.cookie, { status: "INACTIVE" }), { params: Promise.resolve({ id }) });
    expect((await off.json()).data.status).toBe("INACTIVE");
    expect((await statusRoute(apiRequest(`/api/v1/employees/${id}/status`, "POST", owner.cookie, { status: "NOPE" }), { params: Promise.resolve({ id }) })).status).toBe(422);
  });
});
