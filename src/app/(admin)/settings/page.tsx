import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { getDomain } from "@/modules/domains/service";
import { pageAuth } from "@/modules/auth/server";
import { addDomainAction, removeDomainAction, verifyDomainAction } from "./actions";

const ERRORS: Record<string, string> = {
  BAD_REQUEST: "Domínio inválido.",
  CONFLICT: "Domínio indisponível ou já configurado.",
  FORBIDDEN: "Sem permissão ou conta em modo leitura.",
  SUBSCRIPTION_READ_ONLY: "Conta em modo leitura.",
  NOT_FOUND: "Nenhum domínio configurado.",
};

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

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1 className="text-2xl font-semibold">Configurações</h1>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Domínio da página de agendamento</h2>
        {error && <p role="alert" className="text-sm text-red-700">{ERRORS[error] ?? "Não foi possível concluir."}</p>}
        {ok && <p className="text-sm text-green-700">Feito.</p>}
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
