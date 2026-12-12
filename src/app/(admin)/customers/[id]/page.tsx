import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { getCustomer } from "@/modules/customers/service";
import { AppError } from "@/shared/errors/app-error";
import { parseId } from "@/shared/utils/ids";
import { STATUS_LABEL } from "../../bookings/error-messages";
import { anonymizeCustomerAction, updateCustomerAction } from "../actions";
import { CUSTOMER_ERRORS } from "../error-messages";

const MESSAGES: Record<string, string> = { created: "Cliente cadastrado.", updated: "Dados salvos.", anonymized: "Dados pessoais anonimizados." };
const field = "rounded border px-2 py-1 text-sm";

export default async function CustomerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("customers.view")) redirect("/");
  const ctx = requirePermission(auth, "customers.view");
  const id = parseId((await params).id);
  const customer = await getCustomer(ctx, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const q = await searchParams;
  const tz = ctx.timezone ?? "America/Sao_Paulo";
  const fmt = (d: Date) => d.toLocaleString("pt-BR", { timeZone: tz, dateStyle: "short", timeStyle: "short" });

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{customer.name}</h1>
        {q.ok && <p className="text-sm text-green-700">{MESSAGES[q.ok] ?? "Feito."}</p>}
        {q.error && <p role="alert" className="text-sm text-red-700">{CUSTOMER_ERRORS[q.error] ?? "Não foi possível concluir."}</p>}
      </header>

      {customer.anonymizedAt ? (
        <p className="text-sm">Dados pessoais anonimizados em {fmt(customer.anonymizedAt)}. O histórico de reservas foi mantido.</p>
      ) : (
        auth.permissions.has("customers.update") && (
          <form action={updateCustomerAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={customer.id} />
            <label className="flex flex-col text-xs">Nome<input name="name" required minLength={2} defaultValue={customer.name} className={field} /></label>
            <label className="flex flex-col text-xs">Celular<input name="phone" required defaultValue={customer.phone} className={field} /></label>
            <label className="flex flex-col text-xs">E-mail<input name="email" type="email" defaultValue={customer.email ?? ""} className={field} /></label>
            <Button type="submit" size="sm">Salvar</Button>
          </form>
        )
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Histórico de reservas</h2>
        {customer.bookings.length === 0 && <p className="text-sm">Nenhuma reserva.</p>}
        <ul className="text-sm">
          {customer.bookings.map((b) => (
            <li key={b.id}>
              <Link href={`/bookings/${b.id}`} className="underline">{fmt(b.startAt)}</Link> · {b.court.name} · R$ {b.totalAmount.toString()} · {STATUS_LABEL[b.status]}{b.cancelledLate ? " (tardia)" : ""}
            </li>
          ))}
        </ul>
      </section>

      {!customer.anonymizedAt && auth.permissions.has("customers.anonymize") && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">Anonimizar (LGPD)</h2>
          <p className="text-sm">Apaga nome, celular e e-mail. As reservas ficam no histórico. Não pode ser desfeito.</p>
          <form action={anonymizeCustomerAction}>
            <input type="hidden" name="id" value={customer.id} />
            <Button type="submit" variant="outline">Anonimizar dados</Button>
          </form>
        </section>
      )}
    </div>
  );
}
