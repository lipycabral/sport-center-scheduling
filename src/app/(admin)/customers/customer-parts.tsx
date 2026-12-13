import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { listCustomers } from "@/modules/customers/service";
import { createCustomerAction } from "./actions";

const field = "rounded border px-2 py-1 text-sm";

type Result = Awaited<ReturnType<typeof listCustomers>>;

export function SearchForm({ q }: { q: string | undefined }) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col text-xs">Nome, e-mail ou telefone
        <input name="q" defaultValue={q} className={field} />
      </label>
      <Button type="submit" variant="outline" size="sm">Buscar</Button>
    </form>
  );
}

export function CustomersTable({ result }: { result: Result }) {
  return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b"><th className="py-2 pr-3">Nome</th><th className="pr-3">Celular</th><th className="pr-3">E-mail</th><th>Reservas</th></tr></thead>
          <tbody>
            {result.items.map((c) => (
              <tr key={c.id} className="border-b">
                <td className="py-2 pr-3"><Link href={`/customers/${c.id}`} className="underline">{c.name}</Link></td>
                <td className="pr-3">{c.phone}</td>
                <td className="pr-3">{c.email ?? ""}</td>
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
          <label className="flex flex-col text-xs">Celular com DDD<input name="phone" required inputMode="tel" className={field} /></label>
          <label className="flex flex-col text-xs">E-mail<input name="email" type="email" className={field} /></label>
          <Button type="submit" size="sm">Cadastrar</Button>
        </form>
      </section>
  );
}
