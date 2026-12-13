import Link from "next/link";
import type { listCustomers } from "@/modules/customers/service";
import { createCustomerAction } from "./actions";
import { SubmitButton } from "@/components/submit-button";

const field = "";

type Result = Awaited<ReturnType<typeof listCustomers>>;

export function SearchForm({ q }: { q: string | undefined }) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col text-xs">Nome, e-mail ou telefone
        <input name="q" defaultValue={q} className={field} />
      </label>
      <SubmitButton variant="outline" size="sm">Buscar</SubmitButton>
    </form>
  );
}

export function CustomersTable({ result }: { result: Result }) {
  return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr><th>Nome</th><th>Celular</th><th>E-mail</th><th>Reservas</th></tr></thead>
          <tbody>
            {result.items.map((c) => (
              <tr key={c.id} className="border-b">
                <td><Link href={`/customers/${c.id}`} className="underline">{c.name}</Link></td>
                <td>{c.phone}</td>
                <td>{c.email ?? ""}</td>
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
      <nav className="flex items-center gap-3 text-sm">
        {result.page > 1 && <Link href={pageLink(result.page - 1)} className="underline">Anterior</Link>}
        <span>Página {result.page} de {pages} · {result.total} clientes</span>
        {result.page < pages && <Link href={pageLink(result.page + 1)} className="underline">Próxima</Link>}
      </nav>
  );
}

export function NewCustomerSection() {
  return (
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Novo cliente</h2>
        <form action={createCustomerAction} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col text-xs">Nome<input name="name" required minLength={2} className={field} /></label>
          <label className="flex flex-col text-xs">Celular com DDD<input name="phone" data-mask="phone" maxLength={15} required inputMode="tel" className={field} /></label>
          <label className="flex flex-col text-xs">E-mail<input name="email" type="email" className={field} /></label>
          <SubmitButton size="sm">Cadastrar</SubmitButton>
        </form>
      </section>
  );
}
