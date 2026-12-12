import { z } from "zod";
import { hashPassword } from "@/infrastructure/security/password";
import { rateLimit } from "@/infrastructure/security/rate-limit";
import { prisma } from "@/lib/prisma";
import { createAuthToken } from "@/modules/auth/auth-tokens";
import { sendVerificationEmail } from "@/modules/auth/emails";
import { emailSchema, passwordSchema } from "@/modules/auth/schemas";
import { provisionTenant } from "./provision";

const validTimezone = (tz: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return tz.includes("/");
  } catch {
    return false;
  }
};

export const signupSchema = z.object({
  establishmentName: z.string().trim().min(2).max(80),
  ownerName: z.string().trim().min(2).max(80),
  email: emailSchema,
  password: passwordSchema,
  timezone: z.string().refine(validTimezone, "Invalid timezone"),
});

export const slugify = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "") || "arena";

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "P2002";

export async function registerTenant(input: unknown, meta: { ip?: string } = {}): Promise<{ created: boolean }> {
  const data = signupSchema.parse(input);
  await rateLimit(`signup:ip:${meta.ip ?? "unknown"}`, 5, 3600);

  const passwordHash = await hashPassword(data.password);
  const base = slugify(data.establishmentName);

  for (let attempt = 0; attempt < 5; attempt++) {
    if (await prisma.user.findUnique({ where: { email: data.email }, select: { id: true } })) return { created: false };
    const slug = attempt === 0 ? base : `${base}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      const { owner } = await provisionTenant({
        name: data.establishmentName,
        slug,
        timezone: data.timezone,
        owner: { name: data.ownerName, email: data.email, passwordHash },
      });
      await sendVerificationEmail(owner!.email, owner!.name, await createAuthToken(owner!.id, "EMAIL_VERIFICATION"));
      return { created: true };
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }
  throw new Error("could not allocate a unique slug");
}
