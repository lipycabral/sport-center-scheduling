import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { getDomain } from "@/modules/domains/service";
import { getSettings } from "@/modules/tenants/settings";
import { DomainSection, ERRORS, LogoSection, SettingsForm } from "./settings-sections";
import { Toast } from "@/components/toast";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("settings.manage") || !auth.tenantId) redirect("/");
  const { error, ok } = await searchParams;
  const domain = await getDomain(auth.tenantId);
  const loaded = await getSettings(requirePermission(auth, "settings.manage"));

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-3xl font-extrabold tracking-tight">Configurações</h1>
      {error && <Toast kind="error">{ERRORS[error] ?? "Não foi possível concluir."}</Toast>}
      {ok && <Toast kind="success">Salvo.</Toast>}
      <SettingsForm loaded={loaded} />
      <LogoSection tenant={loaded.tenant} />
      <DomainSection domain={domain} />
    </div>
  );
}
