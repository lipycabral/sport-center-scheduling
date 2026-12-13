import { z } from "zod";
import { customerInputSchema } from "@/modules/customers/resolve";
import { MAX_REPEATS } from "./recurrence";

const money = z.preprocess(
  (v) => (typeof v === "string" ? (v.includes(",") ? v.trim().replace(/\./g, "").replace(",", ".") : v.trim()) : v),
  z.union([z.string(), z.number()]).transform(String).pipe(z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, "Invalid amount")),
);
const note = z.preprocess((v) => (v === "" ? null : v), z.string().trim().max(1000).nullable());
const duration = z.coerce.number().int().min(15).max(480);

const bookingFields = z.object({
  courtId: z.string().uuid(),
  startAt: z.coerce.date(),
  durationMinutes: duration,
  customerId: z.string().uuid().optional(),
  customer: customerInputSchema.optional(),
  totalAmount: money.optional(),
  notes: note.optional(),
});
const hasCustomer = (b: { customerId?: string; customer?: unknown }) => !!b.customerId !== !!b.customer;
const customerIssue = { message: "Provide customerId or customer", path: ["customer"] };

export const createBookingSchema = bookingFields.refine(hasCustomer, customerIssue);

export const createRecurringBookingSchema = bookingFields
  .extend({ recurrence: z.object({ frequency: z.enum(["WEEKLY", "MONTHLY"]), repeats: z.coerce.number().int().min(1).max(MAX_REPEATS) }) })
  .refine(hasCustomer, customerIssue);

export const updateBookingSchema = z.object({
  courtId: z.string().uuid().optional(),
  startAt: z.coerce.date().optional(),
  durationMinutes: duration.optional(),
  totalAmount: money.optional(),
  notes: note.optional(),
});

export const cancelBookingSchema = z.object({ reason: z.string().trim().min(3).max(300) });
export const statusSchema = z.object({ status: z.enum(["COMPLETED", "NO_SHOW"]) });

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const listBookingsSchema = z.object({
  q: z.string().trim().max(100).optional(),
  from: day.optional(),
  to: day.optional(),
  courtId: z.string().uuid().optional(),
  status: z.enum(["CONFIRMED", "CANCELLED", "COMPLETED", "NO_SHOW"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
