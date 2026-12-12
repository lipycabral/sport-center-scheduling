import { prisma } from "@/lib/prisma";
import { accessState } from "@/modules/subscriptions/access";

export async function resolveTenantByHost(host: string | null | undefined) {
  const domain = host?.toLowerCase().replace(/:\d+$/, "");
  if (!domain) return null;
  const row = await prisma.tenantDomain.findFirst({
    where: { domain, status: "ACTIVE", tenant: { status: "ACTIVE" } },
    include: { tenant: { include: { subscription: true, settings: true } } },
  });
  if (!row) return null;
  const { subscription, ...tenant } = row.tenant;
  return { tenant, access: subscription ? accessState(subscription) : null };
}
