import { notFound, redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { getBooking } from "@/modules/bookings/service";
import { listCourts } from "@/modules/courts/service";
import { AppError } from "@/shared/errors/app-error";
import { parseId } from "@/shared/utils/ids";
import { CancelSection, EditSection, Header, History, StatusButtons } from "./booking-sections";

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("bookings.view")) redirect("/");
  const ctx = requirePermission(auth, "bookings.view");
  const id = parseId((await params).id);
  const booking = await getBooking(ctx, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const q = await searchParams;
  const tz = ctx.timezone ?? "America/Sao_Paulo";
  const can = (c: Parameters<typeof auth.permissions.has>[0]) => auth.permissions.has(c);
  const courts = (await listCourts(ctx)).filter((c) => c.status === "ACTIVE" || c.id === booking.courtId);
  const fmt = (d: Date) => d.toLocaleString("pt-BR", { timeZone: tz, dateStyle: "short", timeStyle: "short" });
  const started = booking.startAt <= new Date();
  const open = booking.status === "CONFIRMED";

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Header booking={booking} q={q} fmt={fmt} />

      {open && can("bookings.update") && <EditSection booking={booking} courts={courts} tz={tz} />}

      {can("bookings.update") && started && booking.status !== "CANCELLED" && <StatusButtons booking={booking} />}

      {open && can("bookings.cancel") && <CancelSection booking={booking} />}

      <History booking={booking} fmt={fmt} />
    </div>
  );
}
