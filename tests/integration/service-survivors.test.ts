import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { getCalendar } from "@/modules/calendar/service";
import { cancelBooking, completeFinishedBookings, createBooking, getBooking, listBookings, setBookingStatus, updateBooking } from "@/modules/bookings/service";
import { createBlock, createCourt, updateCourt } from "@/modules/courts/service";
import { findOrCreateCustomer } from "@/modules/customers/resolve";
import { anonymizeCustomer, createCustomer, getCustomer, listCustomers, updateCustomer } from "@/modules/customers/service";
import { inviteEmployee, listEmployees, listRoles, setEmployeeStatus, updateEmployee } from "@/modules/employees/service";
import { cancelPublicBooking, createPublicBooking, getPublicBooking, getPublicInfo } from "@/modules/public-booking/service";
import { localToUtc } from "@/shared/utils/time";
import { bookingData, createCustomer as seedCustomer, emailOf } from "../support/factories";
import { freshIp, staffSession } from "../support/session";

const TZ = "America/Manaus";
const at = (local: string) => localToUtc(local, TZ)!;
const D = "2031-07-14";
const phone = () => `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
const courtInput = (over: Record<string, unknown> = {}) => ({
  name: "Quadra 01", sportType: "futsal", hourlyPrice: "100", capacity: "", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 120, bufferMinutes: 0, status: "ACTIVE", ...over,
});
const detailsOf = async (run: Promise<unknown>) => {
  try {
    await run;
  } catch (e) {
    return (e as { details?: { message: string; path: string[] }[] }).details ?? [];
  }
  return [];
};
const keys = (o: object) => Object.keys(o).sort();

async function setup() {
  const s = await staffSession("SUPER_ADMIN");
  const court = await createCourt(s.write("courts.create"), courtInput());
  await prisma.tenantSettings.updateMany({ where: { tenantId: s.tenant.id }, data: { maxAdvanceDays: 5000, minAdvanceMinutes: 0 } });
  const book = (local: string, extra: Record<string, unknown> = {}) =>
    createBooking(s.write("bookings.create"), { courtId: court.id, startAt: at(local).toISOString(), durationMinutes: 60, customer: { name: "João Silva", phone: phone() }, ...extra });
  return { s, court, book };
}
const audit = (tenantId: string, action: string) => prisma.auditLog.findFirstOrThrow({ where: { tenantId, action } });

describe("booking events, audit and validation", () => {
  it("records what happened in events and audit values", async () => {
    const { s, court, book } = await setup();
    const b = await book(`${D}T09:00`);
    const created = await prisma.bookingEvent.findFirstOrThrow({ where: { bookingId: b.id, type: "CREATED" } });
    expect(created.data).toMatchObject({ source: "ADMIN", startAt: at(`${D}T09:00`).toISOString(), endAt: at(`${D}T10:00`).toISOString() });
    expect((await audit(s.tenant.id, "booking.created")).newValues).toMatchObject({ courtId: court.id, totalAmount: "100", startAt: at(`${D}T09:00`).toISOString() });

    await updateBooking(s.write("bookings.update"), b.id, { startAt: at(`${D}T11:00`).toISOString(), notes: "n1" });
    const updated = await prisma.bookingEvent.findFirstOrThrow({ where: { bookingId: b.id, type: "UPDATED" } });
    expect(updated.data).toMatchObject({
      before: { courtId: court.id, startAt: at(`${D}T09:00`).toISOString(), notes: null },
      after: { courtId: court.id, startAt: at(`${D}T11:00`).toISOString(), notes: "n1" },
    });
    const log = await audit(s.tenant.id, "booking.updated");
    expect(log.oldValues).toMatchObject({ startAt: at(`${D}T09:00`).toISOString(), courtId: court.id });
    expect(log.newValues).toMatchObject({ startAt: at(`${D}T11:00`).toISOString(), courtId: court.id });

    await prisma.tenantSettings.updateMany({ where: { tenantId: s.tenant.id }, data: { cancellationNoticeHours: 0 } });
    await cancelBooking(s.write("bookings.cancel"), b.id, { reason: "customer asked" }, at(`${D}T08:00`));
    expect((await prisma.bookingEvent.findFirstOrThrow({ where: { bookingId: b.id, type: "CANCELLED" } })).data).toEqual({ reason: "customer asked", late: false });
    expect((await audit(s.tenant.id, "booking.cancelled")).newValues).toEqual({ reason: "customer asked", late: false });
  });

  it("records status changes", async () => {
    const { s, book } = await setup();
    const b = await book(`${D}T09:00`);
    await setBookingStatus(s.write("bookings.update"), b.id, { status: "NO_SHOW" }, at(`${D}T12:00`));
    expect((await prisma.bookingEvent.findFirstOrThrow({ where: { bookingId: b.id, type: "STATUS_CHANGED" } })).data).toEqual({ from: "CONFIRMED", to: "NO_SHOW" });
    const log = await audit(s.tenant.id, "booking.status_changed");
    expect(log.oldValues).toEqual({ status: "CONFIRMED" });
    expect(log.newValues).toEqual({ status: "NO_SHOW" });
  });

  it("explains duration and placement problems", async () => {
    const { s, court } = await setup();
    const make = (local: string, minutes: number) => createBooking(s.write("bookings.create"), { courtId: court.id, startAt: at(local).toISOString(), durationMinutes: minutes, customer: { name: "João Silva", phone: phone() } });
    expect((await detailsOf(make(`${D}T09:00`, 30)))[0]).toMatchObject({ path: ["durationMinutes"], message: "Duration must be between 60 and 120 minutes" });
    expect((await detailsOf(make(`${D}T23:00`, 60)))[0]).toMatchObject({ path: ["startAt"], message: "OUTSIDE_HOURS" });
  });

  it("refuses to cancel a booking that is not confirmed and lets only one concurrent cancel win", async () => {
    const { s, book } = await setup();
    const done = await book(`${D}T09:00`);
    await prisma.booking.update({ where: { id: done.id }, data: { status: "COMPLETED" } });
    await expect(cancelBooking(s.write("bookings.cancel"), done.id, { reason: "customer asked" })).rejects.toMatchObject({ status: 409, message: "Only confirmed bookings can be cancelled" });

    const racing = await book(`${D}T11:00`);
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => cancelBooking(s.write("bookings.cancel", "bookings.cancel_late"), racing.id, { reason: "customer asked" })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.bookingEvent.count({ where: { bookingId: racing.id, type: "CANCELLED" } })).toBe(1);
  });

  it("exposes booking, list and finished-booking details with exact shapes", async () => {
    const { s, court, book } = await setup();
    const first = await book(`${D}T09:00`, { notes: "a" });
    const later = await book(`${D}T15:00`);
    const view = await getBooking(s.write("bookings.view"), first.id);
    expect(keys(view.court)).toEqual(["id", "name"]);
    expect(view.court.id).toBe(court.id);
    expect(view.customer.name).toBe("João Silva");
    expect(view.events.map((e) => e.type)).toEqual(["CREATED"]);

    const list = await listBookings(s.write("bookings.view"), {});
    expect(list.items.map((i) => i.id)).toEqual([later.id, first.id]);
    expect(keys(list.items[0])).toEqual(["cancelledLate", "court", "customer", "endAt", "id", "notes", "recurrenceGroupId", "source", "startAt", "status", "totalAmount"]);
    expect(keys(list.items[0].court)).toEqual(["id", "name"]);
    expect(keys(list.items[0].customer)).toEqual(["id", "name", "phone"]);
    expect(list.items[1]).toMatchObject({ notes: "a", cancelledLate: false, source: "ADMIN", status: "CONFIRMED" });
    expect((await listBookings(s.write("bookings.view"), { page: 2, pageSize: 1 })).items.map((i) => i.id)).toEqual([first.id]);

    const customer = await seedCustomer(s.tenant.id);
    const old = await prisma.booking.create({ data: bookingData({ tenantId: s.tenant.id, courtId: court.id, customerId: customer.id }, new Date(Date.now() - 7_200_000), new Date(Date.now() - 3_600_000)) });
    const outcome = await completeFinishedBookings();
    expect(outcome.completed).toBeGreaterThanOrEqual(1);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: old.id } })).status).toBe("COMPLETED");
    expect((await prisma.bookingEvent.findFirstOrThrow({ where: { bookingId: old.id, type: "STATUS_CHANGED" } })).data).toEqual({ from: "CONFIRMED", to: "COMPLETED", system: true });
  });
});

describe("calendar court filters", () => {
  it("lists only active courts", async () => {
    const s = await staffSession("SUPER_ADMIN");
    const a = await createCourt(s.write("courts.create"), courtInput({ name: "Alfa" }));
    const b = await createCourt(s.write("courts.create"), courtInput({ name: "Beta" }));
    await updateCourt(s.write("courts.update"), b.id, courtInput({ name: "Beta", status: "INACTIVE" }));
    const cal = await getCalendar(s.write("calendar.view"), { view: "day", date: D });
    expect(cal.columns.map((c) => c.courtId)).toEqual([a.id]);
    await createBlock(s.write("blocks.manage"), a.id, { startAt: at(`${D}T10:00`), endAt: at(`${D}T11:00`), reason: "MAINTENANCE" });
    expect((await getCalendar(s.write("calendar.view"), { view: "day", date: D })).columns[0].items[0].label).toBe("MAINTENANCE");
  });
});

describe("customers", () => {
  it("searches phones only from three digits, orders by name and pages", async () => {
    const s = await staffSession("ATTENDANT");
    const ctx = s.write("customers.create");
    await createCustomer(ctx, { name: "Zeca Lima", phone: "(68) 98765-4321" });
    await createCustomer(ctx, { name: "Abel Costa", phone: "(68) 99999-5555" });
    await createCustomer(ctx, { name: "Mara Dias", phone: "(68) 98111-2222" });
    const view = s.write("customers.view");
    expect((await listCustomers(view, {})).items.map((i) => i.name)).toEqual(["Abel Costa", "Mara Dias", "Zeca Lima"]);
    expect((await listCustomers(view, { page: 2, pageSize: 1 })).items.map((i) => i.name)).toEqual(["Mara Dias"]);
    expect((await listCustomers(view, { q: "z5" })).total).toBe(0);
    expect((await listCustomers(view, { q: "555" })).items.map((i) => i.name)).toEqual(["Abel Costa"]);
    expect((await listCustomers(view, { q: "98" })).total).toBe(0);
    expect(keys((await listCustomers(view, {})).items[0])).toEqual(["_count", "createdAt", "email", "id", "name", "phone"]);
  });

  it("shows bookings with their details and keeps the email on update", async () => {
    const { s, court, book } = await setup();
    const b = await book(`${D}T09:00`);
    const customerId = b.customerId;
    const view = await getCustomer(s.write("customers.view"), customerId);
    expect(view.bookings[0]).toMatchObject({ id: b.id, status: "CONFIRMED", cancelledLate: false });
    expect(keys(view.bookings[0])).toEqual(["cancelledLate", "court", "endAt", "id", "startAt", "status", "totalAmount"]);
    expect(keys(view.bookings[0].court)).toEqual(["name"]);
    expect(court.name).toBe(view.bookings[0].court.name);
    expect((await listCustomers(s.write("customers.view"), {})).items[0]._count.bookings).toBe(1);

    const ctx = s.write("customers.update");
    const updated = await updateCustomer(ctx, customerId, { name: "João Silva Jr", phone: view.phone, email: "joao@example.com" });
    expect(updated.email).toBe("joao@example.com");
    const log = await audit(s.tenant.id, "customer.updated");
    expect(log.oldValues).toMatchObject({ name: "João Silva", email: null });
    expect(log.newValues).toMatchObject({ name: "João Silva Jr", email: "joao@example.com" });
  });

  it("anonymises only once", async () => {
    const s = await staffSession("SUPER_ADMIN");
    const c = await createCustomer(s.write("customers.create"), { name: "Nina Rocha", phone: phone() });
    await anonymizeCustomer(s.write("customers.anonymize"), c.id);
    await anonymizeCustomer(s.write("customers.anonymize"), c.id);
    expect(await prisma.auditLog.count({ where: { tenantId: s.tenant.id, action: "customer.anonymized" } })).toBe(1);
  });

  it("reports invalid phones and recovers from a concurrent duplicate", async () => {
    const s = await staffSession("ATTENDANT");
    const db = s.write("customers.view").db;
    expect((await detailsOf(findOrCreateCustomer(db, { name: "Ana Paula", phone: "12345678" })))[0]).toMatchObject({ path: ["phone"], message: "Invalid Brazilian mobile number" });
    expect((await detailsOf(createCustomer(s.write("customers.create"), { name: "Ana Paula", phone: "12345678" })))[0]).toMatchObject({ path: ["phone"], message: "Invalid Brazilian mobile number" });

    const existing = await createCustomer(s.write("customers.create"), { name: "Ana Paula", phone: "(68) 99999-0001" });
    let reads = 0;
    const racing = {
      customer: {
        findFirst: async () => (reads++ === 0 ? null : existing),
        create: async () => {
          throw Object.assign(new Error("duplicate"), { code: "P2002" });
        },
        findFirstOrThrow: async (args: { where: { phoneNormalized: string } }) => {
          if (args.where.phoneNormalized !== existing.phoneNormalized) throw new Error("wrong lookup");
          return existing;
        },
      },
    };
    expect((await findOrCreateCustomer(racing as never, { name: "Ana Paula", phone: "(68) 99999-0001" })).id).toBe(existing.id);
    const broken = { customer: { findFirst: async () => null, create: async () => { throw new Error("db down"); }, findFirstOrThrow: async () => existing } };
    await expect(findOrCreateCustomer(broken as never, { name: "Ana Paula", phone: "(68) 99999-0001" })).rejects.toThrow("db down");
  });
});

describe("employees", () => {
  it("keeps the phone, exposes role details and audits the invite", async () => {
    const owner = await staffSession("SUPER_ADMIN");
    const email = emailOf();
    const invited = await inviteEmployee(owner.write("users.create"), { name: "Fábio Gomes", email, phone: "(68) 99999-0000", roleId: owner.provisioned.roles.ATTENDANT });
    expect(invited.phone).toBe("(68) 99999-0000");
    const blank = await inviteEmployee(owner.write("users.create"), { name: "Gil Mota", email: emailOf(), phone: "", roleId: owner.provisioned.roles.ATTENDANT });
    expect(blank.phone).toBeNull();
    expect((await audit(owner.tenant.id, "employee.invited")).newValues).toEqual({ roleId: owner.provisioned.roles.ATTENDANT });
    expect((await detailsOf(inviteEmployee(owner.write("users.create"), { name: "Gil Mota", email: emailOf(), roleId: randomUUID() })))[0]).toMatchObject({ path: ["roleId"], message: "Unknown role" });

    const roles = await listRoles(owner.write("users.view"));
    expect(keys(roles[0])).toEqual(["description", "id", "name", "systemKey"]);
    const list = await listEmployees(owner.write("users.view"));
    const row = list.find((u) => u.email === email)!;
    expect(keys(row)).toEqual(["createdAt", "email", "emailVerifiedAt", "id", "invitePending", "lastLoginAt", "name", "phone", "role", "roleId", "status"]);
    expect(keys(row.role!)).toEqual(["id", "name", "systemKey"]);
  });

  it("protects the last active Super Admin and audits updates", async () => {
    const owner = await staffSession("SUPER_ADMIN");
    const manager = await staffSession("MANAGER", owner.provisioned);
    const actor = { ...manager.write("bookings.view"), permissions: owner.ctx.permissions };
    const roles = owner.provisioned.roles;

    await expect(updateEmployee(actor, owner.user.id, { roleId: roles.ATTENDANT })).rejects.toMatchObject({ status: 409 });
    await expect(setEmployeeStatus(actor, owner.user.id, "INACTIVE")).rejects.toMatchObject({ status: 409 });
    expect((await updateEmployee(actor, owner.user.id, { roleId: roles.SUPER_ADMIN, name: "Dona Maria" })).name).toBe("Dona Maria");

    const second = await staffSession("SUPER_ADMIN", owner.provisioned);
    expect((await updateEmployee(actor, second.user.id, { roleId: roles.ATTENDANT })).roleId).toBe(roles.ATTENDANT);
    await expect(updateEmployee(actor, actor.userId, { roleId: roles.ATTENDANT })).rejects.toMatchObject({ status: 403 });
    expect((await updateEmployee(owner.write("users.update"), owner.user.id, { roleId: roles.SUPER_ADMIN, name: "Dona Maria 2" })).name).toBe("Dona Maria 2");

    const log = await prisma.auditLog.findFirstOrThrow({ where: { tenantId: owner.tenant.id, action: "employee.updated", entityId: second.user.id } });
    expect(log.oldValues).toMatchObject({ roleId: roles.SUPER_ADMIN });
    expect(log.newValues).toMatchObject({ roleId: roles.ATTENDANT, name: second.user.name });
    const nameOnly = await updateEmployee(actor, second.user.id, { name: "Novo Nome" });
    expect(nameOnly.roleId).toBe(roles.ATTENDANT);
    const logs = await prisma.auditLog.findMany({ where: { tenantId: owner.tenant.id, action: "employee.updated", entityId: second.user.id }, orderBy: { createdAt: "desc" } });
    expect(logs[0].newValues).toMatchObject({ name: "Novo Nome", roleId: roles.ATTENDANT });
  });

  it("lets the role of an inactive Super Admin change and names the status actions", async () => {
    const owner = await staffSession("SUPER_ADMIN");
    const worker = await staffSession("ATTENDANT", owner.provisioned);
    const ctx = owner.write("users.update");
    expect((await setEmployeeStatus(ctx, worker.user.id, "INACTIVE")).status).toBe("INACTIVE");
    expect((await setEmployeeStatus(ctx, worker.user.id, "ACTIVE")).status).toBe("ACTIVE");
    const actions = (await prisma.auditLog.findMany({ where: { tenantId: owner.tenant.id, entityId: worker.user.id }, orderBy: { createdAt: "asc" } })).map((l) => l.action);
    expect(actions).toEqual(["employee.deactivated", "employee.activated"]);
    await setEmployeeStatus(ctx, worker.user.id, "ACTIVE");
    expect(await prisma.auditLog.count({ where: { tenantId: owner.tenant.id, entityId: worker.user.id } })).toBe(2);

    const manager = await staffSession("MANAGER", owner.provisioned);
    const actor = { ...manager.write("bookings.view"), permissions: owner.ctx.permissions };
    const lone = await staffSession("SUPER_ADMIN");
    const loneManager = await staffSession("MANAGER", lone.provisioned);
    const loneActor = { ...loneManager.write("bookings.view"), permissions: lone.ctx.permissions };
    await prisma.user.update({ where: { id: lone.user.id }, data: { status: "INACTIVE" } });
    expect((await updateEmployee(loneActor, lone.user.id, { roleId: lone.provisioned.roles.ATTENDANT })).roleId).toBe(lone.provisioned.roles.ATTENDANT);
    expect((await setEmployeeStatus(actor, manager.user.id, "ACTIVE")).status).toBe("ACTIVE");
  });
});

describe("public booking details", () => {
  async function publicSetup(settings: Record<string, unknown> = {}) {
    const s = await staffSession("SUPER_ADMIN");
    const host = `${randomUUID().slice(0, 8)}.example.com`;
    await prisma.tenantDomain.create({ data: { tenantId: s.tenant.id, domain: host, status: "ACTIVE", verifiedAt: new Date() } });
    await prisma.tenantSettings.updateMany({ where: { tenantId: s.tenant.id }, data: { maxAdvanceDays: 5000, minAdvanceMinutes: 0, ...settings } });
    const court = await createCourt(s.write("courts.create"), courtInput({ name: "Quadra B", maxDurationMinutes: 60 }));
    return { s, host, court };
  }

  it("lists active courts by name with their public fields", async () => {
    const { s, host, court } = await publicSetup();
    const first = await createCourt(s.write("courts.create"), courtInput({ name: "Quadra A", maxDurationMinutes: 60 }));
    const hidden = await createCourt(s.write("courts.create"), courtInput({ name: "Quadra C", maxDurationMinutes: 60 }));
    await updateCourt(s.write("courts.update"), hidden.id, courtInput({ name: "Quadra C", maxDurationMinutes: 60, status: "INACTIVE" }));
    const info = await getPublicInfo(host);
    expect(info.courts.map((c) => c.id)).toEqual([first.id, court.id]);
    expect(keys(info.courts[0])).toEqual(["defaultDurationMinutes", "description", "hourlyPrice", "id", "imageUrl", "name", "sportType"]);
    expect(info.courts[0].defaultDurationMinutes).toBe(60);
  });

  it("reports invalid phones, off-grid starts and inactive courts", async () => {
    const { s, host, court } = await publicSetup();
    const ip = freshIp();
    const input = (startAt: Date, p = phone()) => ({ courtId: court.id, startAt: startAt.toISOString(), customer: { name: "Ana Souza", phone: p } });
    expect((await detailsOf(createPublicBooking(host, ip, input(at(`${D}T09:00`), "12345678"))))[0]).toMatchObject({ path: ["customer", "phone"], message: "Invalid Brazilian mobile number" });
    expect((await detailsOf(createPublicBooking(host, ip, input(at(`${D}T09:20`)))))[0]).toMatchObject({ path: ["startAt"], message: "INVALID_SLOT" });
    await updateCourt(s.write("courts.update"), court.id, courtInput({ name: "Quadra B", maxDurationMinutes: 60, status: "INACTIVE" }));
    await expect(createPublicBooking(host, ip, input(at(`${D}T09:00`)))).rejects.toMatchObject({ status: 409, message: "Time slot is no longer available" });
  });

  it("counts only this phone's upcoming bookings against the limit", async () => {
    const { s, host, court } = await publicSetup({ maxActiveBookingsPerPhone: 1 });
    const ip = freshIp();
    const mine = phone();
    const make = (local: string, p: string, now?: Date) => createPublicBooking(host, ip, { courtId: court.id, startAt: at(local).toISOString(), customer: { name: "Ana Souza", phone: p } }, now);
    await make(`${D}T09:00`, mine);
    await expect(make(`${D}T10:00`, mine)).rejects.toMatchObject({ status: 409, message: "Active bookings limit reached for this phone" });
    await expect(make(`${D}T11:00`, phone())).resolves.toBeTruthy();

    const past = await findOrCreateCustomer(s.write("customers.view").db, { name: "Bia Lima", phone: phone() });
    await prisma.booking.create({ data: { ...bookingData({ tenantId: s.tenant.id, courtId: court.id, customerId: past.id }, at("2031-07-10T09:00"), at("2031-07-10T10:00")) } });
    await expect(createPublicBooking(host, ip, { courtId: court.id, startAt: at(`${D}T13:00`).toISOString(), customer: { name: "Bia Lima", phone: past.phone } }, at("2031-07-12T00:00"))).resolves.toBeTruthy();
  });

  it("cancels once, names the reason and refuses non-confirmed bookings", async () => {
    const { host, court } = await publicSetup({ cancellationNoticeHours: 0 });
    const ip = freshIp();
    const make = async (local: string) =>
      (await createPublicBooking(host, ip, { courtId: court.id, startAt: at(local).toISOString(), customer: { name: "Ana Souza", phone: phone() } })).token!;
    const token = await make(`${D}T09:00`);
    const results = await Promise.allSettled(Array.from({ length: 4 }, () => cancelPublicBooking(host, freshIp(), token)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const booking = await prisma.booking.findUniqueOrThrow({ where: { publicToken: token } });
    expect(await prisma.bookingEvent.count({ where: { bookingId: booking.id, type: "CANCELLED" } })).toBe(1);
    expect((await prisma.bookingEvent.findFirstOrThrow({ where: { bookingId: booking.id, type: "CANCELLED" } })).data).toEqual({ reason: "Cancelled by customer", by: "customer" });
    await expect(cancelPublicBooking(host, freshIp(), token)).rejects.toMatchObject({ status: 409, message: "Only confirmed bookings can be cancelled" });
    const view = await getPublicBooking(host, token);
    expect(view).toMatchObject({ court: "Quadra B", customerName: "Ana Souza", status: "CANCELLED", canCancel: false });
  });
});
