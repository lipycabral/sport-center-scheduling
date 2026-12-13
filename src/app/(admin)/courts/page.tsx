import { PendingLink } from "@/components/pending-link";
import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { listCourts } from "@/modules/courts/service";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/toast";
import { brl } from "../page-helpers";

export default async function CourtsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("courts.view")) redirect("/");
  const courts = await listCourts(requirePermission(auth, "courts.view"));
  const { ok } = await searchParams;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold tracking-tight">Quadras</h1>
        {auth.permissions.has("courts.create") && (
          <PendingLink href="/courts/new"><Button>Nova quadra</Button></PendingLink>
        )}
      </div>
      {ok === "deleted" && <Toast kind="success">Quadra excluída.</Toast>}
      {courts.length === 0 && (
        <div className="empty"><strong>Nenhuma quadra cadastrada ainda</strong><span className="text-sm">Cadastre a primeira para abrir a agenda.</span></div>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {courts.map((c) => (
          <li key={c.id}>
            <PendingLink href={`/courts/${c.id}`} className="card flex flex-col gap-3 p-3 transition hover:-translate-y-0.5 hover:shadow-lg">
              {c.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.imageUrl} alt={c.name} className="photo" />
              ) : (
                <div className="photo-empty" aria-hidden>{c.name.slice(0, 1).toUpperCase()}</div>
              )}
              <div className="flex items-start justify-between gap-2 px-1 pb-1">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{c.name}</p>
                  <p className="text-sm text-muted-foreground">{c.sportType} · {brl(c.hourlyPrice)}/h</p>
                </div>
                <span className={`pill ${c.status === "ACTIVE" ? "pill-completed" : "pill-no_show"}`}>{c.status === "ACTIVE" ? "Ativa" : "Inativa"}</span>
              </div>
            </PendingLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
