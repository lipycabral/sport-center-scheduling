import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/modules/audit";
import { requirePlatformAdmin, type AuthContext } from "@/modules/auth/session";
import { notFound } from "@/shared/errors/app-error";

const optionalDate = z.preprocess((v) => (v === "" || v == null ? null : new Date(`${v}T23:59:59.999Z`)), z.date().nullable());

export const updateAccountSchema = z.object({
  tenantId: z.string().uuid(),
  tenantStatus: z.enum(["ACTIVE", "SUSPENDED"]),
  subscriptionStatus: z.enum(["TRIALING", "ACTIVE", "SUSPENDED"]),
  planId: z.preprocess((v) => (v === "" ? null : v), z.string().uuid().nullable()),
  validUntil: optionalDate,
  trialEndsAt: optionalDate,
});

export async function updateAccount(ctx: AuthContext, input: unknown) {
  requirePlatformAdmin(ctx);
  const data = updateAccountSchema.parse(input);

  const tenant = await prisma.tenant.findUnique({ where: { id: data.tenantId }, include: { subscription: true } });
  if (!tenant?.subscription) throw notFound("Tenant not found");
  if (data.planId && !(await prisma.plan.findUnique({ where: { id: data.planId } }))) throw notFound("Plan not found");

  const before = { tenantStatus: tenant.status, ...tenant.subscription };
  await prisma.$transaction([
    prisma.tenant.update({ where: { id: tenant.id }, data: { status: data.tenantStatus } }),
    prisma.tenantSubscription.update({
      where: { tenantId: tenant.id },
      data: {
        status: data.subscriptionStatus,
        planId: data.planId,
        validUntil: data.validUntil,
        ...(data.trialEndsAt ? { trialEndsAt: data.trialEndsAt } : {}),
      },
    }),
  ]);
  await recordAudit({
    tenantId: tenant.id,
    userId: ctx.userId,
    action: "subscription.updated",
    entityType: "subscription",
    entityId: tenant.subscription.id,
    oldValues: JSON.parse(JSON.stringify(before)),
    newValues: JSON.parse(JSON.stringify(data)),
  });
}
