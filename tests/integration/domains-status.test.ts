import { beforeEach, describe, expect, it, vi } from "vitest";

const provider = vi.hoisted(() => ({ info: new Map<string, { verified: boolean; misconfigured: boolean } | "throw">(), asked: [] as string[] }));
vi.mock("@/infrastructure/vercel/domains", () => ({
  domainProvider: () => ({
    add: async () => ({ verified: false, misconfigured: false, verification: [] }),
    status: async (domain: string) => {
      provider.asked.push(domain);
      const i = provider.info.get(domain) ?? { verified: false, misconfigured: false };
      if (i === "throw") throw new Error("provider down");
      return { ...i, verification: [] };
    },
    remove: async () => {},
  }),
}));

import { prisma } from "@/lib/prisma";
import { addDomain, refreshDomain, refreshPendingDomains, removeDomain } from "@/modules/domains/service";
import { createStaff } from "../support/factories";

const host = () => `arena-${Math.random().toString(36).slice(2, 10)}.example.com`;
beforeEach(() => {
  provider.info.clear();
  provider.asked.length = 0;
});

describe("domain status transitions", () => {
  it("moves an active domain to error when it stops verifying and recovers", async () => {
    const { tenant } = await createStaff();
    const domain = host();
    await addDomain(tenant.id, domain);
    provider.info.set(domain, { verified: true, misconfigured: false });
    expect((await refreshDomain(tenant.id)).row.status).toBe("ACTIVE");
    provider.info.set(domain, { verified: true, misconfigured: true });
    expect((await refreshDomain(tenant.id)).row.status).toBe("ERROR");
    provider.info.set(domain, { verified: false, misconfigured: false });
    expect((await refreshDomain(tenant.id)).row.status).toBe("PENDING");
    provider.info.set(domain, { verified: true, misconfigured: false });
    expect((await refreshDomain(tenant.id)).row.status).toBe("ACTIVE");
  });

  it("keeps a pending domain pending while it does not verify and keeps the first verification time", async () => {
    const { tenant } = await createStaff();
    const domain = host();
    await addDomain(tenant.id, domain);
    expect((await refreshDomain(tenant.id)).row).toMatchObject({ status: "PENDING", verifiedAt: null });
    provider.info.set(domain, { verified: true, misconfigured: false });
    const first = (await refreshDomain(tenant.id)).row.verifiedAt!;
    await new Promise((r) => setTimeout(r, 15));
    expect((await refreshDomain(tenant.id)).row.verifiedAt).toEqual(first);
  });

  it("refreshes only pending and failing domains and reports activations and failures", async () => {
    const a = await createStaff();
    const b = await createStaff();
    const c = await createStaff();
    const d = await createStaff();
    const [active, pending, broken, failing] = [host(), host(), host(), host()];
    await prisma.tenantDomain.create({ data: { tenantId: a.tenant.id, domain: active, status: "ACTIVE", verifiedAt: new Date() } });
    await addDomain(b.tenant.id, pending);
    await prisma.tenantDomain.create({ data: { tenantId: c.tenant.id, domain: broken, status: "ERROR" } });
    await addDomain(d.tenant.id, failing);
    provider.info.set(pending, { verified: true, misconfigured: false });
    provider.info.set(failing, "throw");

    const result = await refreshPendingDomains();
    expect(provider.asked).not.toContain(active);
    expect(provider.asked).toEqual(expect.arrayContaining([pending, broken, failing]));
    expect(result.activated).toBe(1);
    expect(result.failed).toContain(failing);
    expect(result.failed).not.toContain(pending);
    expect(result.checked).toBeGreaterThanOrEqual(3);
  });

  it("records the domain in the audit values", async () => {
    const { tenant, user } = await createStaff();
    const domain = host();
    await addDomain(tenant.id, domain, user.id);
    await removeDomain(tenant.id, user.id);
    const logs = await prisma.auditLog.findMany({ where: { tenantId: tenant.id }, orderBy: { createdAt: "asc" } });
    expect(logs[0]).toMatchObject({ action: "domain.added", userId: user.id, newValues: { domain } });
    expect(logs[1]).toMatchObject({ action: "domain.removed", userId: user.id, oldValues: { domain } });
  });
});
