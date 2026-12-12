"use server";

import { runAction } from "@/modules/auth/action";
import { timeToMinutes, localToUtc } from "@/shared/utils/time";
import { pageAuth } from "@/modules/auth/server";
import { createBlock, createCourt, deleteCourt, removeBlock, setCourtImage, setCourtSchedule, updateCourt } from "@/modules/courts/service";
import { parseId } from "@/shared/utils/ids";
import { AppError } from "@/shared/errors/app-error";

const fields = (form: FormData) => Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string"));
const back = (id: string, query: string, anchor = "") => `/courts/${id}?${query}${anchor}`;

export async function createCourtAction(form: FormData) {
  await runAction(
    ["courts.create"],
    (ctx) => createCourt(ctx, fields(form)),
    (court) => `/courts/${court.id}?ok=created`,
    (err) => `/courts/new?error=${err.code}`,
  );
}

export async function updateCourtAction(form: FormData) {
  const id = parseId(String(form.get("id")));
  await runAction(["courts.update"], (ctx) => updateCourt(ctx, id, fields(form)), () => back(id, "ok=updated"), (err) => back(id, `error=${err.code}`));
}

export async function deleteCourtAction(form: FormData) {
  const id = parseId(String(form.get("id")));
  await runAction(["courts.delete"], (ctx) => deleteCourt(ctx, id), () => "/courts?ok=deleted", (err) => back(id, `error=${err.code}`));
}

export async function uploadCourtImageAction(form: FormData) {
  const id = parseId(String(form.get("id")));
  const file = form.get("file");
  await runAction(["courts.update"], (ctx) => setCourtImage(ctx, id, file instanceof Blob ? file : null), () => back(id, "ok=image"), (err) => back(id, `error=${err.code}`));
}

export async function saveScheduleAction(form: FormData) {
  const id = parseId(String(form.get("id")));
  const days = Array.from({ length: 7 }, (_, d) => ({
    dayOfWeek: d,
    isAvailable: form.get(`available_${d}`) === "on",
    openingMinute: timeToMinutes(String(form.get(`open_${d}`) ?? "")) ?? -1,
    closingMinute: timeToMinutes(String(form.get(`close_${d}`) ?? "")) ?? -1,
  }));
  await runAction(["courts.update"], (ctx) => setCourtSchedule(ctx, id, days), () => back(id, "ok=schedule"), (err) => back(id, `error=${err.code}`));
}

export async function createBlockAction(form: FormData) {
  const id = parseId(String(form.get("id")));
  const auth = await pageAuth();
  const tz = auth.timezone ?? "America/Sao_Paulo";
  const startLocal = String(form.get("startAt") ?? "");
  const endLocal = String(form.get("endAt") ?? "");
  const input = { startAt: localToUtc(startLocal, tz), endAt: localToUtc(endLocal, tz), reason: form.get("reason"), note: form.get("note") ?? "" };
  const options = { cancelAffected: form.get("cancelAffected"), cancellationReason: form.get("cancellationReason") || undefined };
  const keep = new URLSearchParams({ start: startLocal, end: endLocal, reason: String(form.get("reason") ?? ""), note: String(form.get("note") ?? "") });

  await runAction(
    ["blocks.manage"],
    (ctx) => createBlock(ctx, id, input, options),
    () => back(id, "ok=block", "#blocks"),
    (err: AppError) =>
      err.code === "CONFLICT" && (err.details as { bookings?: unknown })?.bookings
        ? back(id, `conflict=1&${keep}`, "#blocks")
        : back(id, `error=${err.code}`, "#blocks"),
  );
}

export async function removeBlockAction(form: FormData) {
  const id = parseId(String(form.get("id")));
  const blockId = parseId(String(form.get("blockId")));
  await runAction(["blocks.manage"], (ctx) => removeBlock(ctx, id, blockId), () => back(id, "ok=unblock", "#blocks"), (err) => back(id, `error=${err.code}`, "#blocks"));
}
