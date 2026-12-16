import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { getDaySlots } from "@/modules/availability/service";
import { listCourts } from "@/modules/courts/service";
import { isLocalDate, localDateOf } from "@/shared/utils/time";
import { createBookingAction } from "../actions";
import { RecurrenceFields } from "@/components/recurrence-fields";
import { BOOKING_ERRORS } from "../error-messages";
import { Toast } from "@/components/toast";
import { SubmitButton } from "@/components/submit-button";
import { CustomerPicker } from "./customer-picker";
import { DayNav, SlotPicker } from "./slot-picker";

export default async function NewBookingPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("bookings.create")) redirect("/bookings");
  const ctx = requirePermission(auth, "bookings.create");
  const courts = (await listCourts(ctx)).filter((c) => c.status === "ACTIVE");
  const { error, courtId, date, time } = await searchParams;
  const timezone = ctx.timezone ?? "America/Sao_Paulo";

  const header = <h1 className="text-3xl font-extrabold tracking-tight">Nova reserva</h1>;
  if (courts.length === 0) {
    return (
      <div className="flex max-w-3xl flex-col gap-4">
        {header}
        <div className="empty"><strong>Nenhuma quadra ativa</strong><span className="text-sm">Cadastre uma quadra ativa antes de reservar.</span></div>
      </div>
    );
  }

  const today = localDateOf(new Date(), timezone);
  const day = date && isLocalDate(date) ? date : today;
  const court = courts.find((c) => c.id === courtId) ?? courts[0];
  const { slots } = await getDaySlots(ctx.db, court.id, day, { timezone, rules: "admin", allowPast: ctx.permissions.has("bookings.backdate") });

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      {header}
      {error && <Toast kind="error">{BOOKING_ERRORS[error] ?? "Não foi possível concluir."}</Toast>}
      <form action={createBookingAction} data-booking-form className="panel flex flex-col gap-5">
        <input type="hidden" name="courtId" value={court.id} />
        <input type="hidden" name="date" value={day} />
        <input type="hidden" name="time" />
        <input type="hidden" name="durationMinutes" />
        <DayNav courts={courts} courtId={court.id} date={day} today={today} />
        <SlotPicker slots={slots} stepMinutes={court.defaultDurationMinutes} timezone={timezone} selected={time} />
        <label className="flex flex-col gap-1 text-sm">Valor (R$, vazio calcula)
          <input name="totalAmount" data-mask="money" placeholder="0,00" inputMode="decimal" className="max-w-48" />
        </label>
        <label className="flex flex-col gap-1 text-sm">Observações
          <textarea name="notes" rows={2} maxLength={1000} />
        </label>
        <RecurrenceFields />
        <CustomerPicker />
        <SubmitButton className="self-start">Criar reserva</SubmitButton>
      </form>
      <script src="/booking-picker.js" defer />
    </div>
  );
}
