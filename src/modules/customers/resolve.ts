import { z } from "zod";
import type { TenantDb } from "@/infrastructure/database/tenant-db";
import { validationError } from "@/shared/errors/app-error";
import { normalizeBrazilianMobile } from "@/shared/utils/phone";

export const customerInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(8).max(30),
  email: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().toLowerCase().email().max(254).optional()),
});

type Db = Pick<TenantDb, "customer">;

export async function findOrCreateCustomer(db: Db, input: unknown) {
  const parsed = customerInputSchema.safeParse(input);
  if (!parsed.success) throw validationError(parsed.error.issues);
  const { name, phone, email } = parsed.data;
  const phoneNormalized = normalizeBrazilianMobile(phone);
  if (!phoneNormalized) throw validationError([{ path: ["phone"], message: "Invalid Brazilian mobile number" }]);

  const existing = await db.customer.findFirst({ where: { phoneNormalized } });
  if (existing) return existing;
  try {
    return await db.customer.create({ data: { name, phone, phoneNormalized, email } as never });
  } catch (err) {
    if ((err as { code?: string }).code !== "P2002") throw err;
    return db.customer.findFirstOrThrow({ where: { phoneNormalized } });
  }
}
