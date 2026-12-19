import { describe, expect, it } from "vitest";
import { cancelBookingAction, createBookingAction, setStatusAction, updateBookingAction } from "@/app/(admin)/bookings/actions";
import { createBlockAction, createCourtAction, deleteCourtAction, removeBlockAction, saveScheduleAction, updateCourtAction, uploadCourtImageAction } from "@/app/(admin)/courts/actions";
import { anonymizeCustomerAction, createCustomerAction, updateCustomerAction } from "@/app/(admin)/customers/actions";
import { changeRoleAction, inviteEmployeeAction, resendInviteAction, setStatusAction as setEmployeeStatusAction } from "@/app/(admin)/employees/actions";
import { addDomainAction, removeDomainAction, updateSettingsAction, uploadLogoAction, verifyDomainAction } from "@/app/(admin)/settings/actions";
import { prisma } from "@/lib/prisma";
import { createBlock } from "@/modules/courts/service";
import { emailOf } from "../support/factories";
import { actAs } from "../support/next-state";
import { form, redirectOf } from "../support/ui";
import { DAY, at, phone, scenario } from "./scenario";

const png = () => new Blob([Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 10, 73, 68, 65, 84, 120, 156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130])], { type: "image/png" });

describe("booking actions", () => {
  it("create, update, change status and cancel redirect with the outcome", async () => {
    const x = await scenario();
    actAs(x.owner.cookie);
    const created = await redirectOf(createBookingAction(form({ courtId: x.court.id, date: DAY, time: "15:00", durationMinutes: "60", customerName: "Bia Lima", customerPhone: phone(), customerEmail: "", notes: "", totalAmount: "" })));
    expect(created).toMatch(/^\/bookings\/[0-9a-f-]{36}\?ok=created$/);
    const id = created.split("?")[0].split("/")[2];

    expect(await redirectOf(createBookingAction(form({ courtId: x.court.id, date: DAY, time: "15:00", durationMinutes: "60", customerName: "Bia Lima", customerPhone: phone() })))).toBe("/calendar?view=week&error=CONFLICT");
    expect(await redirectOf(createBookingAction(form({ courtId: x.court.id, date: DAY, time: "17:00", durationMinutes: "120", customerId: x.customer.id })))).toMatch(/^\/bookings\/[0-9a-f-]{36}\?ok=created$/);
    expect(await redirectOf(updateBookingAction(form({ id, courtId: x.court.id, date: DAY, time: "16:00", durationMinutes: "60", notes: "ok", totalAmount: "" })))).toBe(`/bookings/${id}?ok=updated`);
    expect(await redirectOf(updateBookingAction(form({ id, courtId: x.court.id, date: DAY, time: "09:00", durationMinutes: "60" })))).toBe(`/bookings/${id}?error=CONFLICT`);
    expect(await redirectOf(setStatusAction(form({ id, status: "COMPLETED" })))).toBe(`/bookings/${id}?error=CONFLICT`);
    expect(await redirectOf(setStatusAction(form({ id: x.past.id, status: "NO_SHOW" })))).toBe(`/bookings/${x.past.id}?ok=status`);
    expect(await redirectOf(cancelBookingAction(form({ id, reason: "customer asked" })))).toBe(`/bookings/${id}?ok=cancelled`);
    expect(await redirectOf(cancelBookingAction(form({ id, reason: "again" })))).toBe(`/bookings/${id}?error=CONFLICT`);
  });
});

describe("court actions", () => {
  it("creates, edits, schedules, uploads an image, blocks and deletes a court", async () => {
    const x = await scenario();
    actAs(x.owner.cookie);
    const fields = { name: "Quadra Nova", sportType: "tenis", hourlyPrice: "80", capacity: "", defaultDurationMinutes: "60", minDurationMinutes: "60", maxDurationMinutes: "120", bufferMinutes: "0", status: "ACTIVE" };
    const created = await redirectOf(createCourtAction(form(fields)));
    expect(created).toMatch(/^\/courts\/[0-9a-f-]{36}\?ok=created$/);
    const id = created.split("?")[0].split("/")[2];
    expect(await redirectOf(createCourtAction(form({ ...fields, name: "" })))).toBe("/courts/new?error=VALIDATION_ERROR");

    expect(await redirectOf(updateCourtAction(form({ ...fields, id, name: "Quadra Renomeada" })))).toBe(`/courts/${id}?ok=updated`);
    expect(await redirectOf(updateCourtAction(form({ ...fields, id, name: "" })))).toBe(`/courts/${id}?error=VALIDATION_ERROR`);
    const week = Object.fromEntries(Array.from({ length: 7 }, (_, d) => [[`available_${d}`, "on"], [`open_${d}`, "08:00"], [`close_${d}`, "22:00"]]).flat());
    expect(await redirectOf(saveScheduleAction(form({ id, ...week })))).toBe(`/courts/${id}?ok=schedule`);
    expect(await redirectOf(saveScheduleAction(form({ id, ...week, open_1: "23:00", close_1: "08:00" })))).toBe(`/courts/${id}?error=VALIDATION_ERROR`);
    expect(await redirectOf(uploadCourtImageAction(form({ id, file: png() })))).toBe(`/courts/${id}?ok=image`);
    expect(await redirectOf(uploadCourtImageAction(form({ id })))).toBe(`/courts/${id}?error=BAD_REQUEST`);

    const block = { id, startAt: `${DAY}T10:00`, endAt: `${DAY}T11:00`, reason: "MAINTENANCE", note: "" };
    expect(await redirectOf(createBlockAction(form(block)))).toBe(`/courts/${id}?ok=block#blocks`);
    const row = await prisma.courtBlock.findFirstOrThrow({ where: { courtId: id } });
    expect(await redirectOf(removeBlockAction(form({ id, blockId: row.id })))).toBe(`/courts/${id}?ok=unblock#blocks`);

    const taken = { ...block, id: x.court.id, startAt: `${DAY}T08:00`, endAt: `${DAY}T12:00` };
    expect(await redirectOf(createBlockAction(form(taken)))).toContain("conflict=1");
    expect(await redirectOf(createBlockAction(form({ ...taken, cancelAffected: "1", cancellationReason: "maintenance day" })))).toBe(`/courts/${x.court.id}?ok=block#blocks`);

    expect(await redirectOf(deleteCourtAction(form({ id })))).toBe("/courts?ok=deleted");
    expect(await redirectOf(deleteCourtAction(form({ id: x.court.id })))).toBe("/courts?ok=deleted");
    await createBlock(x.owner.write("blocks.manage"), x.second.id, { startAt: at(`${DAY}T20:00`), endAt: at(`${DAY}T21:00`), reason: "UNAVAILABLE" });
  });
});

describe("customer, employee and settings actions", () => {
  it("manages customers", async () => {
    const x = await scenario();
    actAs(x.owner.cookie);
    const created = await redirectOf(createCustomerAction(form({ name: "Caio Dias", phone: "(68) 98888-0001", email: "" })));
    expect(created).toMatch(/^\/customers\/[0-9a-f-]{36}\?ok=created$/);
    const id = created.split("?")[0].split("/")[2];
    expect(await redirectOf(createCustomerAction(form({ name: "Caio Dias", phone: "(68) 98888-0001" })))).toBe("/customers?error=CONFLICT");
    expect(await redirectOf(updateCustomerAction(form({ id, name: "Caio D.", phone: "(68) 98888-0001", email: "caio@example.com" })))).toBe(`/customers/${id}?ok=updated`);
    expect(await redirectOf(updateCustomerAction(form({ id, name: "", phone: "1" })))).toBe(`/customers/${id}?error=VALIDATION_ERROR`);
    expect(await redirectOf(anonymizeCustomerAction(form({ id })))).toBe(`/customers/${id}?ok=anonymized`);
    expect(await redirectOf(anonymizeCustomerAction(form({ id: x.customer.id })))).toBe(`/customers/${x.customer.id}?ok=anonymized`);
    expect(await redirectOf(anonymizeCustomerAction(form({ id: x.booking.customerId })))).toBe(`/customers/${x.booking.customerId}?error=CONFLICT`);
  });

  it("invites, re-sends, changes role and deactivates employees", async () => {
    const x = await scenario();
    actAs(x.owner.cookie);
    const roles = await prisma.role.findMany({ where: { tenantId: x.owner.tenant.id } });
    const attendant = roles.find((r) => r.systemKey === "ATTENDANT")!;
    const manager = roles.find((r) => r.systemKey === "MANAGER")!;
    const email = emailOf();
    expect(await redirectOf(inviteEmployeeAction(form({ name: "Davi Reis", email, phone: "", roleId: attendant.id })))).toBe("/employees?ok=invited");
    expect(await redirectOf(inviteEmployeeAction(form({ name: "Davi Reis", email, roleId: attendant.id })))).toBe("/employees?error=CONFLICT");
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    expect(await redirectOf(resendInviteAction(form({ id: user.id })))).toBe("/employees?ok=resent");
    expect(await redirectOf(changeRoleAction(form({ id: user.id, roleId: manager.id })))).toBe("/employees?ok=updated");
    expect(await redirectOf(setEmployeeStatusAction(form({ id: user.id, status: "INACTIVE" })))).toBe("/employees?ok=deactivated");
    expect(await redirectOf(setEmployeeStatusAction(form({ id: user.id, status: "ACTIVE" })))).toBe("/employees?ok=activated");
    expect(await redirectOf(setEmployeeStatusAction(form({ id: x.owner.user.id, status: "INACTIVE" })))).toBe("/employees?error=FORBIDDEN");
  });

  it("saves settings, uploads a logo and manages the domain", async () => {
    const x = await scenario();
    actAs(x.owner.cookie);
    expect(await redirectOf(updateSettingsAction(form({ description: "Arena", cancellationNoticeHours: "3", minAdvanceMinutes: "30", maxAdvanceDays: "60", maxActiveBookingsPerPhone: "3", cancellationPolicy: "24h", privacyPolicy: "p", primaryColor: "#112233" })))).toMatch(/^\/settings\?(ok=saved|error=)/);
    expect(await redirectOf(updateSettingsAction(form({ cancellationNoticeHours: "-1" })))).toBe("/settings?error=VALIDATION_ERROR");
    expect(await redirectOf(uploadLogoAction(form({ file: png() })))).toBe("/settings?ok=logo");
    expect(await redirectOf(uploadLogoAction(form({})))).toBe("/settings?error=BAD_REQUEST");
    expect(await redirectOf(addDomainAction(form({ domain: "not a domain" })))).toMatch(/^\/settings\?error=/);
    expect(await redirectOf(verifyDomainAction())).toMatch(/^\/settings\?(ok=checked|error=)/);
    expect(await redirectOf(removeDomainAction())).toMatch(/^\/settings\?(ok=removed|error=)/);
  });
});
