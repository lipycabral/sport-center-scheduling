import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { resolveTenantByHost } from "@/modules/tenants/resolve-host";

export default async function BookPage() {
  const resolved = await resolveTenantByHost((await headers()).get("host"));
  if (!resolved) notFound();
  const { tenant, access } = resolved;
  return (
    <main className="mx-auto max-w-xl p-6">
      <h1 className="text-2xl font-semibold">{tenant.name}</h1>
      {access?.canWrite === false ? (
        <p className="mt-4">Agendamento indisponível no momento.</p>
      ) : (
        <p className="mt-4">Agendamento online em breve.</p>
      )}
    </main>
  );
}
