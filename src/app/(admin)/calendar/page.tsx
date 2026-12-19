import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { buildGrid } from "@/modules/calendar/grid";
import { getCalendar } from "@/modules/calendar/service";
import { listCourts } from "@/modules/courts/service";
import { AppError } from "@/shared/errors/app-error";
import { addDays } from "@/shared/utils/time";
import { pick } from "../page-helpers";
import { Toast } from "@/components/toast";
import { BOOKING_ERRORS } from "../bookings/error-messages";
import { BookingModal } from "./booking-modal";
import { DayTable, Filters, MonthGrid, Pager, ViewTabs, brDate, type Cal, type Href } from "./calendar-parts";

const STEP = { day: 1, week: 7, month: 0 } as const;

function titleOf(cal: Cal) {
  if (cal.view === "day") return brDate(cal.date);
  if (cal.view === "week") return `${brDate(cal.first)} a ${brDate(cal.last)}`;
  return `${cal.first.slice(5, 7)}/${cal.first.slice(0, 4)}`;
}

function neighbours(cal: Cal) {
  const step = STEP[cal.view];
  return step ? { prev: addDays(cal.date, -step), next: addDays(cal.date, step) } : { prev: addDays(cal.first, -1), next: addDays(cal.last, 1) };
}

const hrefFor = (cal: Cal, q: Record<string, string>): Href => (over) =>
  `/calendar?${new URLSearchParams(Object.entries({ view: cal.view, date: cal.date, courtId: q.courtId, status: q.status, ...over }).filter(([, v]) => v) as [string, string][])}`;

const activeCourts = async (ctx: Parameters<typeof listCourts>[0]) => (await listCourts(ctx)).filter((c) => c.status === "ACTIVE");
const weekStep = (cal: Cal, courts: { id: string; defaultDurationMinutes: number }[]) =>
  cal.view === "week" ? courts.find((c) => c.id === cal.court?.id)?.defaultDurationMinutes : undefined;

const ErrorToast = ({ code }: { code?: string }) => (code ? <Toast kind="error">{BOOKING_ERRORS[code] ?? "Não foi possível concluir."}</Toast> : null);

function Body({ cal, grid, href, canCreate }: { cal: Cal; grid: ReturnType<typeof buildGrid>; href: Href; canCreate: boolean }) {
  if (cal.courts.length === 0) return <div className="empty"><strong>Nenhuma quadra ativa</strong><span className="text-sm">Cadastre uma quadra ativa para ver o calendário.</span></div>;
  if (cal.view === "month") return <MonthGrid cal={cal} href={href} />;
  if (grid.rows.length === 0) return cal.columns.length > 0 ? <div className="empty"><strong>Fechado neste período</strong></div> : null;
  return <DayTable cal={cal} grid={grid} href={href} canCreate={canCreate} />;
}

function CreateBooking({ courts, q }: { courts: Parameters<typeof BookingModal>[0]["courts"]; q: Record<string, string> }) {
  return (
    <BookingModal courts={courts} prefill={{ courtId: q.courtId, date: q.date, time: q.time }} />
  );
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("calendar.view")) redirect("/");
  const ctx = requirePermission(auth, "calendar.view");
  const q = await searchParams;
  const cal = await getCalendar(ctx, pick(q, ["view", "date", "courtId", "status"])).catch((e) => {
    if (e instanceof AppError) redirect("/calendar");
    throw e;
  });
  const href = hrefFor(cal, q);
  const canCreate = auth.permissions.has("bookings.create");
  const courts = canCreate ? await activeCourts(ctx) : [];
  const grid = buildGrid(cal.columns, weekStep(cal, courts));
  const { prev, next } = neighbours(cal);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Calendário</h1>
      <ErrorToast code={q.error} />
      <div className="card flex flex-wrap items-end gap-4 p-4 text-sm">
        <ViewTabs cal={cal} href={href} />
        <Pager title={titleOf(cal)} prev={prev} next={next} href={href} />
        <Filters cal={cal} q={q} />
      </div>
      <Body cal={cal} grid={grid} href={href} canCreate={canCreate} />
      {courts.length > 0 && <CreateBooking courts={courts} q={q} />}
    </div>
  );
}
