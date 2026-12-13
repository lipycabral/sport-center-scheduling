import { prisma } from "@/lib/prisma";
import { TenantForm } from "./tenant-form";

export default async function PlatformPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { ok, error } = await searchParams;
  const [tenants, plans] = await Promise.all([
    prisma.tenant.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { subscription: true, domains: true, users: { where: { role: { systemKey: "SUPER_ADMIN" } }, take: 1 } },
    }),
    prisma.plan.findMany({ orderBy: { code: "asc" } }),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Estabelecimentos ({tenants.length})</h1>
      {ok && <p className="text-sm text-green-700">Salvo.</p>}
      {error && <p role="alert" className="text-sm text-red-700">Não foi possível salvar.</p>}
      {tenants.map((t) => (<TenantForm key={t.id} t={t} plans={plans} />))}
    </div>
  );
}
