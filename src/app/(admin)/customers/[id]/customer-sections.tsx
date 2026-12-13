import { PendingLink } from "@/components/pending-link";
import type { getCustomer } from "@/modules/customers/service";
import { STATUS_LABEL } from "../../bookings/error-messages";
import { anonymizeCustomerAction, updateCustomerAction } from "../actions";
import { CUSTOMER_ERRORS } from "../error-messages";
import { Toast } from "@/components/toast";
import { SubmitButton } from "@/components/submit-button";

const MESSAGES: Record<string, string> = { created: "Cliente cadastrado.", updated: "Dados salvos.", anonymized: "Dados pessoais anonimizados." };
const field = "";

type Customer = Awaited<ReturnType<typeof getCustomer>>;
type Fmt = (d: Date) => string;

export function Header({ customer, q }: { customer: Customer; q: Record<string, string> }) {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="text-3xl font-extrabold tracking-tight">{customer.name}</h1>
      {q.ok && <Toast kind="success">{MESSAGES[q.ok] ?? "Feito."}</Toast>}
      {q.error && <Toast kind="error">{CUSTOMER_ERRORS[q.error] ?? "Não foi possível concluir."}</Toast>}
    </header>
  );
}

export function EditArea({ customer, canUpdate, fmt }: { customer: Customer; canUpdate: boolean; fmt: Fmt }) {
  return (
    <>
  {customer.anonymizedAt ? (
    <p className="text-sm">Dados pessoais anonimizados em {fmt(customer.anonymizedAt)}. O histórico de reservas foi mantido.</p>
  ) : (
    canUpdate && (
      <form action={updateCustomerAction} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={customer.id} />
        <label className="flex flex-col text-xs">Nome<input name="name" required minLength={2} defaultValue={customer.name} className={field} /></label>
        <label className="flex flex-col text-xs">Celular<input name="phone" data-mask="phone" maxLength={15} inputMode="tel" required defaultValue={customer.phone} className={field} /></label>
        <label className="flex flex-col text-xs">E-mail<input name="email" type="email" defaultValue={customer.email ?? ""} className={field} /></label>
        <SubmitButton size="sm">Salvar</SubmitButton>
      </form>
    )
  )}
    </>
  );
}

export function BookingHistory({ customer, fmt }: { customer: Customer; fmt: Fmt }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-medium">Histórico de reservas</h2>
      {customer.bookings.length === 0 && <p className="text-sm">Nenhuma reserva.</p>}
      <ul className="text-sm">
        {customer.bookings.map((b) => (
          <li key={b.id}>
            <PendingLink href={`/bookings/${b.id}`} className="underline">{fmt(b.startAt)}</PendingLink> · {b.court.name} · R$ {b.totalAmount.toString()} · {STATUS_LABEL[b.status]}{b.cancelledLate ? " (tardia)" : ""}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AnonymizeSection({ customer }: { customer: Customer }) {
  return (
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Anonimizar (LGPD)</h2>
        <p className="text-sm">Apaga nome, celular e e-mail. As reservas ficam no histórico. Não pode ser desfeito.</p>
        <form action={anonymizeCustomerAction}>
          <input type="hidden" name="id" value={customer.id} />
          <SubmitButton variant="outline" data-confirm="Anonimizar os dados deste cliente? O nome, telefone e e-mail serão apagados e isso não pode ser desfeito." data-confirm-label="Anonimizar">Anonimizar dados</SubmitButton>
        </form>
      </section>
  );
}
