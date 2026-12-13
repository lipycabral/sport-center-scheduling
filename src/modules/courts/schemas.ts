import { z } from "zod";

const money = z.preprocess(
  (v) => (typeof v === "string" ? (v.includes(",") ? v.trim().replace(/\./g, "").replace(",", ".") : v.trim()) : v),
  z.union([z.string(), z.number()]).transform(String).pipe(z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, "Invalid amount")),
);
const optionalInt = (max: number) =>
  z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(0).max(max).nullable());
const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

export const courtFields = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.preprocess((v) => (v === "" ? null : v), z.string().trim().max(1000).nullable()).optional(),
  sportType: z.string().trim().min(2).max(40),
  capacity: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(1).max(1000).nullable()).optional(),
  hourlyPrice: money,
  defaultDurationMinutes: int(15, 480),
  minDurationMinutes: int(15, 480),
  maxDurationMinutes: int(15, 480),
  bufferMinutes: int(0, 240),
  minAdvanceMinutes: optionalInt(60 * 24 * 365).optional(),
  maxAdvanceDays: optionalInt(730).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]),
});

const durationsValid = (c: { minDurationMinutes: number; defaultDurationMinutes: number; maxDurationMinutes: number }) =>
  c.minDurationMinutes <= c.defaultDurationMinutes && c.defaultDurationMinutes <= c.maxDurationMinutes;
const durationsMessage = { message: "Durations must satisfy min <= default <= max", path: ["defaultDurationMinutes"] };

export const courtSchema = courtFields.refine(durationsValid, durationsMessage);

export const scheduleSchema = z
  .array(
    z.object({
      dayOfWeek: int(0, 6),
      isAvailable: z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean()),
      openingMinute: int(0, 1439),
      closingMinute: int(1, 1440),
    }),
  )
  .length(7)
  .refine((days) => new Set(days.map((d) => d.dayOfWeek)).size === 7, "Every weekday must appear once")
  .refine((days) => days.every((d) => !d.isAvailable || d.closingMinute > d.openingMinute), "Closing must be after opening");

export const blockSchema = z.object({
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  reason: z.enum(["MAINTENANCE", "PRIVATE_EVENT", "UNAVAILABLE", "INTERNAL_USE"]),
  note: z.preprocess((v) => (v === "" ? null : v), z.string().trim().max(300).nullable()).optional(),
});

export const blockOptionsSchema = z.object({
  cancelAffected: z.preprocess((v) => v === true || v === "on" || v === "true" || v === "1", z.boolean()).default(false),
  cancellationReason: z.string().trim().min(3).max(300).optional(),
});

export { durationsValid, durationsMessage };
