import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { addDomain, refreshDomain, refreshPendingDomains, removeDomain } from "@/modules/domains/service";
import { resolveTenantByHost } from "@/modules/tenants/resolve-host";
import { createStaff } from "../support/factories";

const host = () => `arena-${Math.random().toString(36).slice(2, 10)}.example.com`;

describe("domains (fake provider)", () => {
  it("adds as pending, activates on verification and resolves the tenant by host", async () => {
    const { tenant } = await createStaff();
    const domain = host();
    const { row } = await addDomain(tenant.id, ` HTTPS://${domain.toUpperCase()}/ `);
    expect(row).toMatchObject({ domain, status: "PENDING" });
    expect(await resolveTenantByHost(domain)).toBeNull();

    const { row: active } = await refreshDomain(tenant.id);
    expect(active.status).toBe("ACTIVE");
    expect(active.verifiedAt).not.toBeNull();
    expect((await resolveTenantByHost(`${domain}:443`))?.tenant.id).toBe(tenant.id);
  });

  it("allows one domain per tenant and a domain only once overall", async () => {
    const a = await createStaff();
    const b = await createStaff();
    const domain = host();
    await addDomain(a.tenant.id, domain);
    await expect(addDomain(a.tenant.id, host())).rejects.toMatchObject({ status: 409 });
    await expect(addDomain(b.tenant.id, domain)).rejects.toMatchObject({ status: 409 });
  });

  it("stops resolving when the tenant is suspended and after removal", async () => {
    const { tenant } = await createStaff();
    const domain = host();
    await addDomain(tenant.id, domain);
    await refreshDomain(tenant.id);

    await prisma.tenant.update({ where: { id: tenant.id }, data: { status: "SUSPENDED" } });
    expect(await resolveTenantByHost(domain)).toBeNull();
    await prisma.tenant.update({ where: { id: tenant.id }, data: { status: "ACTIVE" } });
    expect(await resolveTenantByHost(domain)).not.toBeNull();

    await removeDomain(tenant.id);
    expect(await resolveTenantByHost(domain)).toBeNull();
  });

  it("the job activates every pending domain", async () => {
    const { tenant } = await createStaff();
    await addDomain(tenant.id, host());
    const result = await refreshPendingDomains();
    expect(result.activated).toBeGreaterThanOrEqual(1);
    expect((await prisma.tenantDomain.findFirstOrThrow({ where: { tenantId: tenant.id } })).status).toBe("ACTIVE");
  });

  it("records the domain changes in the audit log", async () => {
    const { tenant, user } = await createStaff();
    await addDomain(tenant.id, host(), user.id);
    await removeDomain(tenant.id, user.id);
    const actions = (await prisma.auditLog.findMany({ where: { tenantId: tenant.id }, orderBy: { createdAt: "asc" } })).map((a) => a.action);
    expect(actions).toEqual(["domain.added", "domain.removed"]);
  });
});
