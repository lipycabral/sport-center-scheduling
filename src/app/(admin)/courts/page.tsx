import Link from "next/link";
import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { listCourts } from "@/modules/courts/service";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/toast";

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
          <Link href="/courts/new"><Button>Nova quadra</Button></Link>
        )}
      </div>
      {ok === "deleted" && <Toast kind="success">Quadra excluída.</Toast>}
      {courts.length === 0 && <p className="text-sm">Nenhuma quadra cadastrada ainda.</p>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {courts.map((c) => (
          <li key={c.id} className="flex flex-col gap-1 card p-5">
            {c.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.imageUrl} alt={c.name} className="mb-2 h-32 w-full rounded object-cover" />
            )}
            <Link href={`/courts/${c.id}`} className="font-medium underline">{c.name}</Link>
            <span className="text-sm">{c.sportType} · R$ {c.hourlyPrice.toString()}/h · {c.status === "ACTIVE" ? "Ativa" : "Inativa"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
