import Link from "next/link";
import { Button } from "@/components/ui/button";
import { pageAuth } from "@/modules/auth/server";
import { MENU } from "@/shared/constants/menu";
import { logoutAction } from "../(auth)/actions";

export const metadata = { robots: { index: false, follow: false } };

const fmt = (d: Date, tz: string | null) => d.toLocaleDateString("pt-BR", { timeZone: tz ?? "America/Sao_Paulo" });

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const auth = await pageAuth();
  const items = MENU.filter((m) => auth.permissions.has(m.permission));
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="flex w-full flex-col gap-1 border-b p-3 md:w-56 md:border-b-0 md:border-r md:p-4">
        <p className="mb-2 text-sm font-medium md:mb-4">{auth.name}</p>
        <nav className="flex flex-1 flex-row flex-wrap gap-1 md:flex-col">
          {items.map((i) => (
            <Link key={i.href} href={i.href} className="rounded px-2 py-1 text-sm hover:bg-zinc-100">
              {i.label}
            </Link>
          ))}
        </nav>
        <form action={logoutAction} className="mt-2 md:mt-0">
          <Button type="submit" variant="outline" size="sm">Sair</Button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-6">
        {auth.access && auth.access.phase !== "ACTIVE" && (
          <p className="mb-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm">
            {auth.access.phase === "TRIAL" && `Período de teste até ${fmt(auth.access.expiresAt!, auth.timezone)}.`}
            {auth.access.phase === "GRACE" &&
              `Acesso vencido em ${fmt(auth.access.expiresAt!, auth.timezone)}. Carência até ${fmt(auth.access.graceEndsAt!, auth.timezone)}, depois o painel fica somente leitura.`}
            {auth.access.phase === "READ_ONLY" && "Painel em modo leitura. Seus dados estão preservados. Fale com a gente para liberar o plano."}
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
