import Link from "next/link";
import { pageAuth } from "@/modules/auth/server";
import { MENU } from "@/shared/constants/menu";
import { logoutAction } from "../(auth)/actions";
import { SubmitButton } from "@/components/submit-button";

export const metadata = { robots: { index: false, follow: false } };

const fmt = (d: Date, tz: string | null) => d.toLocaleDateString("pt-BR", { timeZone: tz ?? "America/Sao_Paulo" });

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const auth = await pageAuth();
  const items = MENU.filter((m) => auth.permissions.has(m.permission));
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex w-full flex-col gap-4 border-b bg-white p-4 md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:border-b-0 md:border-r md:p-5">
        <div className="flex items-center gap-3">
          <span className="brand-mark" aria-hidden>{auth.name.slice(0, 1).toUpperCase()}</span>
          <p className="truncate text-sm font-semibold">{auth.name}</p>
        </div>
        <nav className="flex flex-1 flex-row gap-1 overflow-x-auto md:flex-col md:overflow-visible">
          {items.map((i) => (
            <Link key={i.href} href={i.href} className="nav-link whitespace-nowrap">
              {i.label}
            </Link>
          ))}
        </nav>
        <form action={logoutAction}>
          <SubmitButton variant="outline" size="sm" className="w-full">Sair</SubmitButton>
        </form>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-9">
        <div className="mx-auto flex max-w-6xl flex-col gap-6">
          {auth.access && auth.access.phase !== "ACTIVE" && (
            <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {auth.access.phase === "TRIAL" && `Período de teste até ${fmt(auth.access.expiresAt!, auth.timezone)}.`}
              {auth.access.phase === "GRACE" &&
                `Acesso vencido em ${fmt(auth.access.expiresAt!, auth.timezone)}. Carência até ${fmt(auth.access.graceEndsAt!, auth.timezone)}, depois o painel fica somente leitura.`}
              {auth.access.phase === "READ_ONLY" && "Painel em modo leitura. Seus dados estão preservados. Fale com a gente para liberar o plano."}
            </p>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}
