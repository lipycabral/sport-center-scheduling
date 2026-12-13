import { PendingLink } from "@/components/pending-link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { listBookings } from "@/modules/bookings/service";
import { listCourts } from "@/modules/courts/service";
import { AppError } from "@/shared/errors/app-error";
import { dateTimeFormatter, pageCount, pick } from "../page-helpers";
import { BookingsTable, FilterForm, PageNav } from "./bookings-parts";
import { BOOKING_ERRORS } from "./error-messages";
import { Toast } from "@/components/toast";

export default async function BookingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("bookings.view")) redirect("/");
  const ctx = requirePermission(auth, "bookings.view");
  const q = await searchParams;
  const tz = ctx.timezone ?? "America/Sao_Paulo";
  const courts = await listCourts(ctx);
  const filters = pick(q, ["q", "from", "to", "courtId", "status", "page"]);
  const result = await listBookings(ctx, filters).catch((e) => {
    if (e instanceof AppError) return null;
    throw e;
  });
  const invalid = result === null;
  const fmt = dateTimeFormatter(tz);
  const pages = pageCount(result);
  const pageLink = (p: number) => `/bookings?${new URLSearchParams({ ...filters, page: String(p) })}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold tracking-tight">Reservas</h1>
        {auth.permissions.has("bookings.create") && <PendingLink href="/bookings/new"><Button>Nova reserva</Button></PendingLink>}
      </div>
      <FilterForm q={q} courts={courts} />
      {invalid && <Toast kind="error">{BOOKING_ERRORS.VALIDATION_ERROR}</Toast>}
      {result && result.items.length === 0 && <div className="empty"><strong>Nenhuma reserva encontrada</strong><span className="text-sm">Ajuste os filtros ou crie uma nova reserva.</span></div>}
      {result && result.items.length > 0 && <BookingsTable result={result} fmt={fmt} />}
      {result && <PageNav result={result} pages={pages} pageLink={pageLink} />}
    </div>
  );
}
