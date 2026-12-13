import { GetForm } from "@/components/get-form";
import { PendingLink } from "@/components/pending-link";
import type { listCustomers } from "@/modules/customers/service";
import { createCustomerAction } from "./actions";
import { SubmitButton } from "@/components/submit-button";

const field = "";

type Result = Awaited<ReturnType<typeof listCustomers>>;

export function SearchForm({ q }: { q: string | undefined }) {
  return (
    <GetForm className="card flex flex-wrap items-end gap-3 p-4">
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Nome, e-mail ou telefone
        <input name="q" defaultValue={q} className={field} />
      </label>
      <SubmitButton variant="outline" size="sm">Buscar</SubmitButton>
    </GetForm>
  );
}

export function CustomersTable({ result }: { result: Result }) {
  return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr><th>Nome</th><th>Celular</th><th>E-mail</th><th>Reservas</th></tr></thead>
          <tbody>
            {result.items.map((c) => (
              <tr key={c.id}>
                <td><PendingLink href={`/customers/${c.id}`} className="font-semibold hover:text-primary">{c.name}</PendingLink></td>
                <td>{c.phone}</td>
                <td>{c.email ?? "-"}</td>
                <td>{c._count.bookings}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
  );
}

export function PageNav({ result, pages, pageLink }: { result: Result; pages: number; pageLink: (p: number) => string }) {
  return (
      <nav className="flex items-center justify-center gap-4 text-sm">
        {result.page > 1 && <PendingLink href={pageLink(result.page - 1)} className="underline">Anterior</PendingLink>}
        <span>Página {result.page} de {pages} · {result.total} clientes</span>
        {result.page < pages && <PendingLink href={pageLink(result.page + 1)} className="underline">Próxima</PendingLink>}
      </nav>
  );
}

export function NewCustomerSection() {
  return (
      <section className="panel flex flex-col gap-3">
        <h2>Novo cliente</h2>
        <form action={createCustomerAction} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Nome<input name="name" required minLength={2} className={field} /></label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Celular com DDD<input name="phone" data-mask="phone" maxLength={15} required inputMode="tel" className={field} /></label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">E-mail<input name="email" type="email" className={field} /></label>
          <SubmitButton size="sm">Cadastrar</SubmitButton>
        </form>
      </section>
  );
}
