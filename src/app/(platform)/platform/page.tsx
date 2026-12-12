import { Button } from "@/components/ui/button";
import { prisma } from "@/lib/prisma";
import { accessState } from "@/modules/subscriptions/access";
import { updateAccountAction } from "./actions";

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");
const field = "rounded border px-2 py-1 text-sm";

export default async function PlatformPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { ok, error } = await searchParams;
  const [tenants, plans] = await Promise.all([
    prisma.tenant.findMany({
      orderBy: { createdAt: "desc" },
      include: { subscription: true, domains: true, users: { where: { role: { systemKey: "SUPER_ADMIN" } }, take: 1 } },
    }),
    prisma.plan.findMany({ orderBy: { code: "asc" } }),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Estabelecimentos ({tenants.length})</h1>
      {ok && <p className="text-sm text-green-700">Salvo.</p>}
      {error && <p role="alert" className="text-sm text-red-700">Não foi possível salvar.</p>}
      {tenants.map((t) => {
        const sub = t.subscription;
        const state = sub ? accessState(sub) : null;
        return (
          <form key={t.id} action={updateAccountAction} className="flex flex-col gap-2 rounded border p-3">
            <input type="hidden" name="tenantId" value={t.id} />
            <p className="text-sm">
              <strong>{t.name}</strong> ({t.slug}) · {t.users[0]?.email ?? "sem dono"} · domínio:{" "}
              {t.domains[0] ? `${t.domains[0].domain} (${t.domains[0].status})` : "nenhum"} · fase: {state?.phase ?? "?"}
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs">Conta
                <select name="tenantStatus" defaultValue={t.status} className={`${field} block`}>
                  <option value="ACTIVE">ACTIVE</option><option value="SUSPENDED">SUSPENDED</option>
                </select>
              </label>
              <label className="text-xs">Assinatura
                <select name="subscriptionStatus" defaultValue={sub?.status} className={`${field} block`}>
                  <option value="TRIALING">TRIALING</option><option value="ACTIVE">ACTIVE</option><option value="SUSPENDED">SUSPENDED</option>
                </select>
              </label>
              <label className="text-xs">Plano
                <select name="planId" defaultValue={sub?.planId ?? ""} className={`${field} block`}>
                  <option value="">sem plano</option>
                  {plans.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
                </select>
              </label>
              <label className="text-xs">Fim do teste
                <input type="date" name="trialEndsAt" defaultValue={day(sub?.trialEndsAt ?? null)} className={`${field} block`} />
              </label>
              <label className="text-xs">Válido até
                <input type="date" name="validUntil" defaultValue={day(sub?.validUntil ?? null)} className={`${field} block`} />
              </label>
              <Button type="submit" size="sm">Salvar</Button>
            </div>
          </form>
        );
      })}
    </div>
  );
}
