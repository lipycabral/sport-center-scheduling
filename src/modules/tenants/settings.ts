import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/modules/audit";
import type { TenantContext } from "@/modules/auth/session";
import { removeImage, uploadImage } from "@/modules/storage/images";
import { parse } from "@/shared/http/validate";
import { isValidTimezone } from "@/shared/utils/time";

const text = (max: number) => z.preprocess((v) => (v === "" ? null : v), z.string().trim().max(max).nullable());
const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

export const settingsSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: text(30),
  email: z.preprocess((v) => (v === "" ? null : v), z.string().trim().toLowerCase().email().max(254).nullable()),
  address: text(200),
  timezone: z.string().refine(isValidTimezone, "Invalid timezone"),
  description: text(1000),
  minAdvanceMinutes: int(0, 60 * 24 * 365),
  maxAdvanceDays: int(1, 730),
  cancellationPolicy: text(2000),
  cancellationNoticeHours: int(0, 720),
  maxActiveBookingsPerPhone: int(1, 50),
  privacyPolicy: text(10000),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid color"),
});

export async function getSettings(ctx: TenantContext) {
  const [tenant, settings] = await Promise.all([
    prisma.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId } }),
    ctx.db.tenantSettings.findFirstOrThrow(),
  ]);
  const theme = (settings.publicTheme ?? {}) as { primaryColor?: string };
  return { tenant, settings, primaryColor: theme.primaryColor ?? "#16a34a" };
}

export async function updateSettings(ctx: TenantContext, input: unknown) {
  const data = parse(settingsSchema.partial(), input);
  const before = await getSettings(ctx);
  const merged = parse(settingsSchema, {
    name: before.tenant.name,
    phone: before.tenant.phone ?? "",
    email: before.tenant.email ?? "",
    address: before.tenant.address ?? "",
    timezone: before.tenant.timezone,
    description: before.settings.description ?? "",
    minAdvanceMinutes: before.settings.minAdvanceMinutes,
    maxAdvanceDays: before.settings.maxAdvanceDays,
    cancellationPolicy: before.settings.cancellationPolicy ?? "",
    cancellationNoticeHours: before.settings.cancellationNoticeHours,
    maxActiveBookingsPerPhone: before.settings.maxActiveBookingsPerPhone,
    privacyPolicy: before.settings.privacyPolicy ?? "",
    primaryColor: before.primaryColor,
    ...data,
  });
  const { name, phone, email, address, timezone, primaryColor, ...rest } = merged;
  await prisma.tenant.update({ where: { id: ctx.tenantId }, data: { name, phone, email, address, timezone } });
  await ctx.db.tenantSettings.updateMany({ where: {}, data: { ...rest, publicTheme: { primaryColor } } });
  await recordAudit({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    action: "settings.updated",
    entityType: "tenant",
    entityId: ctx.tenantId,
    oldValues: JSON.parse(JSON.stringify({ ...before.tenant, ...before.settings })),
    newValues: JSON.parse(JSON.stringify(merged)),
  });
  return getSettings(ctx);
}

export async function setLogo(ctx: TenantContext, file: File | Blob | null | undefined) {
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId } });
  const url = await uploadImage(ctx.tenantId, "logos", file);
  await prisma.tenant.update({ where: { id: ctx.tenantId }, data: { logoUrl: url } });
  await removeImage(tenant.logoUrl);
  await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "settings.logo_updated", entityType: "tenant", entityId: ctx.tenantId });
  return url;
}
