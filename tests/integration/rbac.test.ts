import { describe, expect, it } from "vitest";
import { login } from "@/modules/auth/service";
import { authenticate, requirePermission } from "@/modules/auth/session";
import { PASSWORD, createCourt, createStaff } from "../support/factories";

const ctxOf = async (role: "SUPER_ADMIN" | "MANAGER" | "ATTENDANT", shared?: Awaited<ReturnType<typeof createStaff>>["provisioned"]) => {
  const { user } = await createStaff({ role, tenant: shared });
  const { tokens } = await login(user.email, PASSWORD, { ip: `10.1.${Math.floor(Math.random() * 250)}.1` });
  return authenticate(tokens.accessToken);
};

describe("requirePermission", () => {
  it("applies the system role matrix", async () => {
    const attendant = await ctxOf("ATTENDANT");
    expect(() => requirePermission(attendant, "bookings.create")).not.toThrow();
    expect(() => requirePermission(attendant, "finance.view")).toThrow();
    expect(() => requirePermission(attendant, "bookings.backdate")).toThrow();
    expect(() => requirePermission(attendant, "bookings.view", "settings.manage")).toThrow();

    const manager = await ctxOf("MANAGER");
    expect(() => requirePermission(manager, "bookings.backdate", "finance.view")).not.toThrow();
    expect(() => requirePermission(manager, "settings.manage")).toThrow();

    const admin = await ctxOf("SUPER_ADMIN");
    expect(() => requirePermission(admin, "settings.manage", "roles.manage")).not.toThrow();
  });

  it("gives a db scoped to the user's own tenant", async () => {
    const a = await ctxOf("SUPER_ADMIN");
    const b = await ctxOf("SUPER_ADMIN");
    const courtB = await createCourt(b.tenantId!);
    const dbA = requirePermission(a, "courts.view").db;
    expect(await dbA.court.findUnique({ where: { id: courtB.id } })).toBeNull();
  });

  it("refuses a user without tenant or role", async () => {
    const ctx = await ctxOf("SUPER_ADMIN");
    expect(() => requirePermission({ ...ctx, tenantId: null }, "courts.view")).toThrow();
  });
});
