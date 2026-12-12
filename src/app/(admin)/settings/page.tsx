import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getDomain } from "@/modules/domains/service";
import { pageAuth } from "@/modules/auth/server";
import { getSettings } from "@/modules/tenants/settings";
import { requirePermission } from "@/modules/auth/session";
import { addDomainAction, removeDomainAction, updateSettingsAction, uploadLogoAction, verifyDomainAction } from "./actions";

const ERRORS: Record<string, string> = {
  VALIDATION_ERROR: "Confira os campos do formulário.",
  BAD_REQUEST: "Domínio inválido.",
  CONFLICT: "Domínio indisponível ou já configurado.",
  FORBIDDEN: "Sem permissão ou conta em modo leitura.",
  SUBSCRIPTION_READ_ONLY: "Conta em modo leitura.",
  NOT_FOUND: "Nenhum domínio configurado.",
};

const TIMEZONES = ["America/Sao_Paulo", "America/Manaus", "America/Cuiaba", "America/Rio_Branco", "America/Noronha"];

const STATUS: Record<string, string> = {
  PENDING: "Aguardando configuração do DNS",
  ACTIVE: "Ativo",
  ERROR: "Com problema no DNS",
};

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("settings.manage") || !auth.tenantId) redirect("/");
  const { error, ok } = await searchParams;
  const domain = await getDomain(auth.tenantId);
  const { tenant, settings, primaryColor } = await getSettings(requirePermission(auth, "settings.manage"));
  const box = "rounded border px-3 py-2";

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1 className="text-2xl font-semibold">Configurações</h1>
      {error && <p role="alert" className="text-sm text-red-700">{ERRORS[error] ?? "Não foi possível concluir."}</p>}
      {ok && <p className="text-sm text-green-700">Salvo.</p>}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Estabelecimento e regras de agendamento</h2>
        <form action={updateSettingsAction} className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">Nome
            <input name="name" required minLength={2} defaultValue={tenant.name} className={box} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Telefone
            <input name="phone" defaultValue={tenant.phone ?? ""} className={box} />
          </label>
          <label className="flex flex-col gap-1 text-sm">E-mail
            <input name="email" type="email" defaultValue={tenant.email ?? ""} className={box} />
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">Endereço
            <input name="address" defaultValue={tenant.address ?? ""} className={box} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Fuso horário
            <select name="timezone" defaultValue={tenant.timezone} className={box}>
              {[tenant.timezone, ...TIMEZONES.filter((t) => t !== tenant.timezone)].map((t) => (<option key={t} value={t}>{t}</option>))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">Cor da página pública
            <input name="primaryColor" type="color" defaultValue={primaryColor} className="h-10 w-20 rounded border" />
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">Descrição
            <textarea name="description" rows={2} defaultValue={settings.description ?? ""} className={box} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Antecedência mínima (min)
            <input name="minAdvanceMinutes" type="number" min={0} required defaultValue={settings.minAdvanceMinutes} className={box} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Prazo máximo (dias)
            <input name="maxAdvanceDays" type="number" min={1} required defaultValue={settings.maxAdvanceDays} className={box} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Aviso mínimo para cancelar (horas)
            <input name="cancellationNoticeHours" type="number" min={0} required defaultValue={settings.cancellationNoticeHours} className={box} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Reservas futuras ativas por telefone
            <input name="maxActiveBookingsPerPhone" type="number" min={1} required defaultValue={settings.maxActiveBookingsPerPhone} className={box} />
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">Política de cancelamento
            <textarea name="cancellationPolicy" rows={3} defaultValue={settings.cancellationPolicy ?? ""} className={box} />
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">Política de privacidade
            <textarea name="privacyPolicy" rows={3} defaultValue={settings.privacyPolicy ?? ""} className={box} />
          </label>
          <Button type="submit" className="self-start">Salvar</Button>
        </form>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Logotipo</h2>
        {tenant.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={tenant.logoUrl} alt="Logotipo" className="h-20 w-auto self-start rounded" />
        )}
        <form action={uploadLogoAction} className="flex items-center gap-2">
          <input type="file" name="file" accept="image/png,image/jpeg,image/webp" required className="text-sm" />
          <Button type="submit" variant="outline">Enviar</Button>
        </form>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Domínio da página de agendamento</h2>
        {domain ? (
          <>
            <p className="text-sm">
              <strong>{domain.domain}</strong>: {STATUS[domain.status]}
            </p>
            {domain.status !== "ACTIVE" && (
              <p className="text-sm">
                No seu provedor de DNS, crie um registro CNAME para <code>cname.vercel-dns.com</code> (subdomínio, como
                agenda.suaarena.com.br) ou um registro A para <code>76.76.21.21</code> (domínio raiz). Depois clique em
                verificar. A propagação pode levar algumas horas.
              </p>
            )}
            <div className="flex gap-2">
              <form action={verifyDomainAction}><Button type="submit">Verificar agora</Button></form>
              <form action={removeDomainAction}><Button type="submit" variant="outline">Remover</Button></form>
            </div>
          </>
        ) : (
          <form action={addDomainAction} className="flex gap-2">
            <input name="domain" required placeholder="agenda.suaarena.com.br" className="flex-1 rounded border px-3 py-2" />
            <Button type="submit">Adicionar</Button>
          </form>
        )}
      </section>
    </div>
  );
}
