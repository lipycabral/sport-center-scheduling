import type { getDomain } from "@/modules/domains/service";
import type { getSettings } from "@/modules/tenants/settings";
import { addDomainAction, removeDomainAction, updateSettingsAction, uploadLogoAction, verifyDomainAction } from "./actions";
import { SubmitButton } from "@/components/submit-button";

export const ERRORS: Record<string, string> = {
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

const box = "";

type Loaded = Awaited<ReturnType<typeof getSettings>>;

export function SettingsForm({ loaded }: { loaded: Loaded }) {
  const { tenant, settings, primaryColor } = loaded;
  return (
    <section className="panel flex flex-col gap-3">
      <h2>Estabelecimento</h2>
      <form action={updateSettingsAction} className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">Nome
          <input name="name" required minLength={2} defaultValue={tenant.name} className={box} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Telefone
          <input name="phone" data-mask="phone" maxLength={15} inputMode="tel" defaultValue={tenant.phone ?? ""} className={box} />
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
          <input name="primaryColor" type="color" defaultValue={primaryColor} className="!h-11 !w-24 !p-1" />
        </label>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">Descrição
          <textarea name="description" rows={2} defaultValue={settings.description ?? ""} className={box} />
        </label>
        <h3 className="mt-3 border-t pt-5 text-base font-bold sm:col-span-2">Regras de agendamento</h3>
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
        <h3 className="mt-3 border-t pt-5 text-base font-bold sm:col-span-2">Políticas</h3>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">Política de cancelamento
          <textarea name="cancellationPolicy" rows={3} defaultValue={settings.cancellationPolicy ?? ""} className={box} />
        </label>
        <label className="flex flex-col gap-1 text-sm sm:col-span-2">Política de privacidade
          <textarea name="privacyPolicy" rows={3} defaultValue={settings.privacyPolicy ?? ""} className={box} />
        </label>
        <SubmitButton className="self-start" pendingText="Salvando...">Salvar configurações</SubmitButton>
      </form>
    </section>
  );
}

export function LogoSection({ tenant }: { tenant: Loaded["tenant"] }) {
  return (
    <section className="panel flex flex-col gap-3">
      <h2>Logotipo</h2>
      {tenant.logoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={tenant.logoUrl} alt="Logotipo" className="h-20 w-auto self-start rounded-xl border bg-white p-2" />
      )}
      <form action={uploadLogoAction} className="flex max-w-md flex-col gap-2 sm:flex-row sm:items-center">
        <input type="file" name="file" accept="image/png,image/jpeg,image/webp" required className="text-sm" />
        <SubmitButton variant="outline" pendingText="Enviando..." className="sm:shrink-0">Enviar</SubmitButton>
      </form>
    </section>
  );
}

export function DomainSection({ domain }: { domain: Awaited<ReturnType<typeof getDomain>> }) {
  return (
    <section className="panel flex flex-col gap-3">
      <h2>Domínio da página de agendamento</h2>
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
            <form action={verifyDomainAction}><SubmitButton>Verificar agora</SubmitButton></form>
            <form action={removeDomainAction}><SubmitButton variant="outline" data-confirm="Remover o domínio próprio? A página pública deixa de abrir por ele." data-confirm-label="Remover domínio">Remover</SubmitButton></form>
          </div>
        </>
      ) : (
        <form action={addDomainAction} className="flex gap-2">
          <input name="domain" required placeholder="agenda.suaarena.com.br" className="flex-1" />
          <SubmitButton>Adicionar</SubmitButton>
        </form>
      )}
    </section>
  );
}
