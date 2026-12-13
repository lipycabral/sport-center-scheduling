import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { listCourts } from "@/modules/courts/service";
import { createBookingAction } from "../actions";
import { BookingFields } from "../booking-fields";
import { BOOKING_ERRORS } from "../error-messages";
import { Toast } from "@/components/toast";
import { SubmitButton } from "@/components/submit-button";

const field = "";

export default async function NewBookingPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("bookings.create")) redirect("/bookings");
  const ctx = requirePermission(auth, "bookings.create");
  const courts = (await listCourts(ctx)).filter((c) => c.status === "ACTIVE");
  const { error, courtId, date, time } = await searchParams;

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Nova reserva</h1>
      {error && <Toast kind="error">{BOOKING_ERRORS[error] ?? "Não foi possível concluir."}</Toast>}
      {courts.length === 0 ? (
        <p className="text-sm">Cadastre uma quadra ativa antes de reservar.</p>
      ) : (
        <form action={createBookingAction} className="flex flex-col gap-4">
          <BookingFields courts={courts} timezone={ctx.timezone ?? "America/Sao_Paulo"} defaults={{ courtId, date, time }} />
          <fieldset className="flex flex-col gap-2 card p-5">
            <legend className="px-1 text-sm font-medium">Cliente</legend>
            <label className="flex flex-col gap-1 text-sm">Nome
              <input name="customerName" required minLength={2} className={field} />
            </label>
            <label className="flex flex-col gap-1 text-sm">Celular com DDD
              <input name="customerPhone" data-mask="phone" maxLength={15} required inputMode="tel" placeholder="(68) 99999-9999" className={field} />
            </label>
            <label className="flex flex-col gap-1 text-sm">E-mail (opcional)
              <input name="customerEmail" type="email" className={field} />
            </label>
          </fieldset>
          <SubmitButton className="self-start">Criar reserva</SubmitButton>
        </form>
      )}
    </div>
  );
}
