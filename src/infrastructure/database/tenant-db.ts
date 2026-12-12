import { prisma } from "@/lib/prisma";

export const TENANT_SCOPED_MODELS = [
  "TenantDomain",
  "TenantSubscription",
  "TenantSettings",
  "Role",
  "User",
  "Court",
  "Customer",
  "Booking",
  "CourtSchedule",
  "CourtBlock",
  "BookingEvent",
  "AuditLog",
] as const;

const SCOPED = new Set<string>(TENANT_SCOPED_MODELS);

const WHERE_OPS = new Set([
  "findMany",
  "findFirst",
  "findFirstOrThrow",
  "findUnique",
  "findUniqueOrThrow",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
]);
const CREATE_OPS = new Set(["create", "createMany", "createManyAndReturn"]);

type Obj = Record<string, unknown>;
type Args = { where?: Obj; data?: unknown; create?: Obj; update?: Obj };

function scopeWhere(where: Obj | undefined, tenantId: string): Obj {
  if (where?.tenantId !== undefined && where.tenantId !== tenantId) {
    throw new Error("tenant scope violation: where.tenantId differs from the scoped tenant");
  }
  return { ...where, tenantId };
}

function scopeCreate(data: Obj, tenantId: string): Obj {
  if (data.tenant !== undefined) throw new Error("tenant scope violation: use tenantId, not the tenant relation");
  if (data.tenantId !== undefined && data.tenantId !== tenantId) {
    throw new Error("tenant scope violation: data.tenantId differs from the scoped tenant");
  }
  return { ...data, tenantId };
}

function assertNoTenantChange(data: unknown) {
  const d = data as Obj | undefined;
  if (d && (d.tenantId !== undefined || d.tenant !== undefined)) {
    throw new Error("tenant scope violation: tenantId cannot be changed");
  }
}

export function tenantDb(tenantId: string) {
  if (!tenantId) throw new Error("tenantDb requires a tenantId");
  return prisma.$extends({
    name: "tenant-scope",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!SCOPED.has(model)) {
            throw new Error(`tenantDb cannot access ${model}; use the root prisma client deliberately`);
          }
          const a = (args ?? {}) as Args;
          if (WHERE_OPS.has(operation)) {
            assertNoTenantChange(a.data);
            return query({ ...a, where: scopeWhere(a.where, tenantId) });
          }
          if (CREATE_OPS.has(operation)) {
            const data = Array.isArray(a.data)
              ? a.data.map((d) => scopeCreate(d as Obj, tenantId))
              : scopeCreate(a.data as Obj, tenantId);
            return query({ ...a, data });
          }
          if (operation === "upsert") {
            assertNoTenantChange(a.update);
            return query({ ...a, where: scopeWhere(a.where, tenantId), create: scopeCreate(a.create ?? {}, tenantId) } as never);
          }
          throw new Error(`tenantDb does not support operation ${operation}`);
        },
      },
    },
  });
}

export type TenantDb = ReturnType<typeof tenantDb>;
