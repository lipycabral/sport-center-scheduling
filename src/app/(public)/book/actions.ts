"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppError } from "@/shared/errors/app-error";
import { cancelPublicBookingByToken, createPublicBooking } from "@/modules/public-booking/service";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

async function origin() {
  const h = await headers();
  return { host: h.get("host"), ip: h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "unknown" };
}

export async function createPublicBookingAction(form: FormData) {
  const { host, ip } = await origin();
  const courtId = text(form, "courtId");
  const startAt = text(form, "startAt");
  const date = text(form, "date");
  let target: string;
  try {
    if (text(form, "consent") !== "on") throw new AppError("VALIDATION_ERROR", 422, "Consent required");
    const { token } = await createPublicBooking(host, ip, {
      courtId,
      startAt,
      customer: { name: text(form, "name"), phone: text(form, "phone"), email: text(form, "email") },
    });
    target = `/book/${token}?ok=created`;
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    const back = new URLSearchParams({ courtId, date, startAt, error: err.code });
    target = err.code === "CONFLICT" ? `/book?${new URLSearchParams({ courtId, date, error: "CONFLICT" })}` : `/book?${back}`;
  }
  redirect(target);
}

export async function cancelPublicBookingAction(form: FormData) {
  const { ip } = await origin();
  const token = text(form, "token");
  let status = "cancelled";
  try {
    await cancelPublicBookingByToken(ip, token);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    status = err.code;
  }
  redirect(status === "cancelled" ? `/book/${token}?ok=cancelled` : `/book/${token}?error=${status}`);
}
