import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { listCustomers } from "@/modules/customers/service";
import { AppError } from "@/shared/errors/app-error";
import { pageCount, pick } from "../page-helpers";
import { CustomersTable, NewCustomerSection, PageNav, SearchForm } from "./customer-parts";
import { CUSTOMER_ERRORS } from "./error-messages";
import { Toast } from "@/components/toast";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("customers.view")) redirect("/");
  const ctx = requirePermission(auth, "customers.view");
  const q = await searchParams;
  const filters = pick(q, ["q", "page"]);
  const result = await listCustomers(ctx, filters).catch((e) => {
    if (e instanceof AppError) return null;
    throw e;
  });
  const pages = pageCount(result);
  const pageLink = (p: number) => `/customers?${new URLSearchParams({ ...filters, page: String(p) })}`;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Clientes</h1>
      {q.error && <Toast kind="error">{CUSTOMER_ERRORS[q.error] ?? "Não foi possível concluir."}</Toast>}
      <SearchForm q={q.q} />
      {result && result.items.length === 0 && <div className="empty"><strong>Nenhum cliente encontrado.</strong><span className="text-sm">Tente outra busca ou cadastre um cliente abaixo.</span></div>}
      {result && result.items.length > 0 && <CustomersTable result={result} />}
      {result && <PageNav result={result} pages={pages} pageLink={pageLink} />}
      {auth.permissions.has("customers.create") && <NewCustomerSection />}
    </div>
  );
}
