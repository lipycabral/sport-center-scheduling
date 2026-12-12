import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { TENANT_SCOPED_MODELS, tenantDb } from "@/infrastructure/database/tenant-db";
import { prisma } from "@/lib/prisma";
import { createCourt, createCustomer, createTenant } from "../support/factories";

describe("tenantDb", () => {
  it("covers every model that has a tenantId column", () => {
    const withTenantId = Object.entries(Prisma)
      .filter(([k, v]) => k.endsWith("ScalarFieldEnum") && "tenantId" in (v as object))
      .map(([k]) => k.replace("ScalarFieldEnum", ""))
      .sort();
    expect(withTenantId).toEqual([...TENANT_SCOPED_MODELS].sort());
  });

  it("only returns rows of its own tenant", async () => {
    const a = await createTenant();
    const b = await createTenant();
    const courtA = await createCourt(a.id);
    const courtB = await createCourt(b.id);
    const db = tenantDb(a.id);

    expect((await db.court.findMany()).map((c) => c.id)).toEqual([courtA.id]);
    expect(await db.court.findUnique({ where: { id: courtB.id } })).toBeNull();
    expect(await db.court.count()).toBe(1);
  });

  it("cannot update or delete another tenant's rows", async () => {
    const a = await createTenant();
    const b = await createTenant();
    const courtB = await createCourt(b.id);
    const db = tenantDb(a.id);

    await expect(db.court.update({ where: { id: courtB.id }, data: { name: "hacked" } })).rejects.toThrow();
    expect((await db.court.deleteMany({ where: { id: courtB.id } })).count).toBe(0);
    expect((await prisma.court.findUnique({ where: { id: courtB.id } }))?.name).toBe("Court");
  });

  it("stamps the tenant on create and refuses a different one", async () => {
    const a = await createTenant();
    const b = await createTenant();
    const db = tenantDb(a.id);

    const court = await db.court.create({ data: { name: "New", sportType: "tennis", hourlyPrice: "50" } as never });
    expect(court.tenantId).toBe(a.id);
    await expect(
      db.court.create({ data: { tenantId: b.id, name: "x", sportType: "x", hourlyPrice: "1" } }),
    ).rejects.toThrow(/tenant scope violation/);
    await expect(db.court.update({ where: { id: court.id }, data: { tenantId: b.id } })).rejects.toThrow(
      /tenant scope violation/,
    );
  });

  it("scopes upsert and createMany", async () => {
    const a = await createTenant();
    const b = await createTenant();
    const db = tenantDb(a.id);
    const courtB = await createCourt(b.id);

    await expect(
      db.customer.createMany({
        data: [
          { name: "x", phone: "+5568999991111", phoneNormalized: "+5568999991111" },
          { tenantId: b.id, name: "y", phone: "+5568999992222", phoneNormalized: "+5568999992222" },
        ] as never,
      }),
    ).rejects.toThrow(/tenant scope violation/);

    const upserted = await db.court.upsert({
      where: { id: courtB.id },
      create: { name: "z", sportType: "x", hourlyPrice: "1" } as never,
      update: { name: "hacked" },
    });
    expect(upserted.tenantId).toBe(a.id);
    expect(upserted.id).not.toBe(courtB.id);
    expect((await prisma.court.findUnique({ where: { id: courtB.id } }))?.name).toBe("Court");
  });

  it("refuses models that are not tenant scoped", async () => {
    const a = await createTenant();
    await createCustomer(a.id);
    await expect(tenantDb(a.id).permission.findMany()).rejects.toThrow(/cannot access/);
  });
});

describe("tenantDb transactions", () => {
  it("keeps the tenant scope inside interactive transactions", async () => {
    const a = await createTenant();
    const b = await createTenant();
    await createCourt(a.id);
    const courtB = await createCourt(b.id);
    const seen = await tenantDb(a.id).$transaction(async (tx) => ({
      all: await tx.court.findMany(),
      foreign: await tx.court.findUnique({ where: { id: courtB.id } }),
    }));
    expect(seen.all).toHaveLength(1);
    expect(seen.foreign).toBeNull();
  });
});
