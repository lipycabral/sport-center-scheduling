import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { listCustomers } from "@/modules/customers/service";
import { AppError } from "@/shared/errors/app-error";
import { createCustomerAction } from "./actions";
import { CUSTOMER_ERRORS } from "./error-messages";

const field = "rounded border px-2 py-1 text-sm";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("customers.view")) redirect("/");
  const ctx = requirePermission(auth, "customers.view");
  const q = await searchParams;
  const filters = Object.fromEntries(Object.entries({ q: q.q, page: q.page }).filter(([, v]) => v));
  const result = await listCustomers(ctx, filters).catch((e) => {
    if (e instanceof AppError) return null;
    throw e;
  });
  const pages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;
  const pageLink = (p: number) => `/customers?${new URLSearchParams({ ...filters, page: String(p) })}`;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Clientes</h1>
      {q.error && <p role="alert" className="text-sm text-red-700">{CUSTOMER_ERRORS[q.error] ?? "Não foi possível concluir."}</p>}
      <form method="get" className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col text-xs">Nome, e-mail ou telefone
          <input name="q" defaultValue={q.q} className={field} />
        </label>
        <Button type="submit" variant="outline" size="sm">Buscar</Button>
      </form>
      {result && result.items.length === 0 && <p className="text-sm">Nenhum cliente encontrado.</p>}
      {result && result.items.length > 0 && (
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
      )}
      {result && (
        <nav className="flex items-center gap-3 text-sm">
          {result.page > 1 && <Link href={pageLink(result.page - 1)} className="underline">Anterior</Link>}
          <span>Página {result.page} de {pages} · {result.total} clientes</span>
          {result.page < pages && <Link href={pageLink(result.page + 1)} className="underline">Próxima</Link>}
        </nav>
      )}
      {auth.permissions.has("customers.create") && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">Novo cliente</h2>
          <form action={createCustomerAction} className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col text-xs">Nome<input name="name" required minLength={2} className={field} /></label>
            <label className="flex flex-col text-xs">Celular com DDD<input name="phone" required inputMode="tel" className={field} /></label>
            <label className="flex flex-col text-xs">E-mail<input name="email" type="email" className={field} /></label>
            <Button type="submit" size="sm">Cadastrar</Button>
          </form>
        </section>
      )}
    </div>
  );
}
