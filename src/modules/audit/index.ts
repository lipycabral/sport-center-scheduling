import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

type Entry = {
  tenantId: string | null;
  userId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValues?: Prisma.InputJsonValue;
  newValues?: Prisma.InputJsonValue;
  ip?: string;
};

export const recordAudit = (e: Entry) => prisma.auditLog.create({ data: e });
