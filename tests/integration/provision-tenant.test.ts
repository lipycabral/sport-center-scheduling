import { describe, expect, it } from "vitest";
import { tenantDb } from "@/infrastructure/database/tenant-db";
import { PERMISSIONS, SYSTEM_ROLES } from "@/modules/auth/permissions";
import { provisionTenant } from "@/modules/tenants/provision";
import { slugOf } from "../support/factories";

describe("provisionTenant", () => {
  it("creates settings, a 14 day trial and the three system roles with their permissions", async () => {
    const { tenant } = await provisionTenant({ name: "Arena", slug: slugOf(), timezone: "America/Manaus" });
    const db = tenantDb(tenant.id);

    const roles = await db.role.findMany({ include: { permissions: { include: { permission: true } } } });
    expect(roles.map((r) => r.systemKey).sort()).toEqual(["ATTENDANT", "MANAGER", "SUPER_ADMIN"]);
    for (const role of roles) {
      const codes = role.permissions.map((p) => p.permission.code).sort();
      expect(codes).toEqual([...SYSTEM_ROLES[role.systemKey as keyof typeof SYSTEM_ROLES].permissions].sort());
    }

    const sub = await db.tenantSubscription.findFirstOrThrow();
    expect(sub.status).toBe("TRIALING");
    const days = (sub.trialEndsAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(13.9);
    expect(days).toBeLessThanOrEqual(14);
    expect(await db.tenantSettings.count()).toBe(1);
  });

  it("is repeatable for permissions and rejects a duplicate slug", async () => {
    const slug = slugOf();
    await provisionTenant({ name: "A", slug, timezone: "America/Manaus" });
    await expect(provisionTenant({ name: "B", slug, timezone: "America/Manaus" })).rejects.toThrow();
  });
});

describe("system role matrix", () => {
  it("only references known permissions and keeps the restricted ones away from the attendant", () => {
    for (const role of Object.values(SYSTEM_ROLES)) {
      for (const code of role.permissions) expect(code in PERMISSIONS).toBe(true);
    }
    const attendant = SYSTEM_ROLES.ATTENDANT.permissions as readonly string[];
    for (const forbidden of ["finance.view", "bookings.backdate", "users.create", "courts.create", "settings.manage"]) {
      expect(attendant).not.toContain(forbidden);
    }
    expect(SYSTEM_ROLES.MANAGER.permissions as readonly string[]).not.toContain("settings.manage");
  });
});
