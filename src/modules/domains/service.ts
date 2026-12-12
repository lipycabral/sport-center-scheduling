import type { DomainStatus } from "@/generated/prisma/client";
import { tenantDb } from "@/infrastructure/database/tenant-db";
import { domainProvider, type DomainInfo } from "@/infrastructure/vercel/domains";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/modules/audit";
import { badRequest, conflict, notFound } from "@/shared/errors/app-error";

const HOSTNAME = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function normalizeDomain(input: string): string {
  const domain = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/\.$/, "");
  const platform = new URL(env().APP_URL).hostname;
  const blocked =
    !HOSTNAME.test(domain) ||
    domain === platform ||
    (platform !== "localhost" && domain.endsWith(`.${platform}`)) ||
    (env().NODE_ENV === "production" && domain.endsWith(".localhost"));
  if (blocked) throw badRequest("Invalid domain");
  return domain;
}

const toStatus = (info: DomainInfo, previous: DomainStatus): DomainStatus =>
  info.verified && !info.misconfigured ? "ACTIVE" : previous === "ACTIVE" ? "ERROR" : "PENDING";

export async function getDomain(tenantId: string) {
  return tenantDb(tenantId).tenantDomain.findFirst();
}

export async function addDomain(tenantId: string, input: string, actorId: string | null = null) {
  const domain = normalizeDomain(input);
  const db = tenantDb(tenantId);
  if (await db.tenantDomain.findFirst()) throw conflict("This establishment already has a domain");
  if (await prisma.tenantDomain.findUnique({ where: { domain } })) throw conflict("Domain unavailable");

  const info = await domainProvider().add(domain);
  const row = await db.tenantDomain.create({
    data: { domain, status: toStatus(info, "PENDING"), verifiedAt: info.verified ? new Date() : null } as never,
  });
  await recordAudit({ tenantId, userId: actorId, action: "domain.added", entityType: "tenant_domain", entityId: row.id, newValues: { domain } });
  return { row, info };
}

export async function refreshDomain(tenantId: string) {
  const db = tenantDb(tenantId);
  const row = await db.tenantDomain.findFirst();
  if (!row) throw notFound("No domain configured");
  const info = await domainProvider().status(row.domain);
  const status = toStatus(info, row.status);
  const updated = await db.tenantDomain.update({
    where: { id: row.id },
    data: { status, verifiedAt: status === "ACTIVE" ? (row.verifiedAt ?? new Date()) : row.verifiedAt },
  });
  return { row: updated, info };
}

export async function removeDomain(tenantId: string, actorId: string | null = null) {
  const db = tenantDb(tenantId);
  const row = await db.tenantDomain.findFirst();
  if (!row) return;
  await domainProvider().remove(row.domain);
  await db.tenantDomain.delete({ where: { id: row.id } });
  await recordAudit({ tenantId, userId: actorId, action: "domain.removed", entityType: "tenant_domain", entityId: row.id, oldValues: { domain: row.domain } });
}

export async function refreshPendingDomains() {
  const rows = await prisma.tenantDomain.findMany({ where: { status: { in: ["PENDING", "ERROR"] } } });
  let activated = 0;
  const failed: string[] = [];
  for (const row of rows) {
    try {
      const { row: updated } = await refreshDomain(row.tenantId);
      if (updated.status === "ACTIVE") activated++;
    } catch {
      failed.push(row.domain);
    }
  }
  return { checked: rows.length, activated, failed };
}
