import { notFound, redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { getCustomer } from "@/modules/customers/service";
import { AppError } from "@/shared/errors/app-error";
import { parseId } from "@/shared/utils/ids";
import { AnonymizeSection, BookingHistory, EditArea, Header } from "./customer-sections";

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
      <Header customer={customer} q={q} />

      <EditArea customer={customer} canUpdate={auth.permissions.has("customers.update")} fmt={fmt} />

      <BookingHistory customer={customer} fmt={fmt} />

      {!customer.anonymizedAt && auth.permissions.has("customers.anonymize") && <AnonymizeSection customer={customer} />}
    </div>
  );
}
