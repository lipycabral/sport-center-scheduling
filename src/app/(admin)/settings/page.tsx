import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { getDomain } from "@/modules/domains/service";
import { getSettings } from "@/modules/tenants/settings";
import { DomainSection, ERRORS, LogoSection, SettingsForm } from "./settings-sections";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("settings.manage") || !auth.tenantId) redirect("/");
  const { error, ok } = await searchParams;
  const domain = await getDomain(auth.tenantId);
  const loaded = await getSettings(requirePermission(auth, "settings.manage"));

  return (
    <div className="flex max-w-xl flex-col gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Configurações</h1>
      {error && <p role="alert" className="text-sm text-red-700">{ERRORS[error] ?? "Não foi possível concluir."}</p>}
      {ok && <p className="text-sm text-green-700">Salvo.</p>}
      <SettingsForm loaded={loaded} />
      <LogoSection tenant={loaded.tenant} />
      <DomainSection domain={domain} />
    </div>
  );
}
