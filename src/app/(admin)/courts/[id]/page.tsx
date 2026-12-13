import { notFound, redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { findBlockConflicts, getCourt, listBlocks } from "@/modules/courts/service";
import { AppError } from "@/shared/errors/app-error";
import { parseId } from "@/shared/utils/ids";
import { localToUtc } from "@/shared/utils/time";
import { BlocksSection, DeleteSection, DetailsSection, ImageSection, ScheduleSection } from "../court-sections";
import { COURT_ERRORS } from "../error-messages";
import { Toast } from "@/components/toast";

const MESSAGES: Record<string, string> = {
  created: "Quadra criada.",
  updated: "Dados salvos.",
  image: "Imagem atualizada.",
  schedule: "Horários salvos.",
  block: "Bloqueio criado.",
  unblock: "Bloqueio removido.",
};

type Ctx = Parameters<typeof findBlockConflicts>[0];

async function conflictsOf(ctx: Ctx, id: string, q: Record<string, string>, tz: string) {
  const start = q.conflict && q.start ? localToUtc(q.start, tz) : null;
  const end = q.conflict && q.end ? localToUtc(q.end, tz) : null;
  return start && end ? findBlockConflicts(ctx, id, start, end) : [];
}

function Header({ name, q }: { name: string; q: Record<string, string> }) {
  return (
    <header className="flex flex-col gap-2">
      <h1 className="text-3xl font-extrabold tracking-tight">{name}</h1>
      {q.ok && <Toast kind="success">{MESSAGES[q.ok] ?? "Feito."}</Toast>}
      {q.error && <Toast kind="error">{COURT_ERRORS[q.error] ?? "Não foi possível concluir."}</Toast>}
    </header>
  );
}

export default async function CourtPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const auth = await pageAuth();
  if (!auth.permissions.has("courts.view")) redirect("/");
  const ctx = requirePermission(auth, "courts.view");
  const id = parseId((await params).id);
  const court = await getCourt(ctx, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const q = await searchParams;
  const tz = auth.timezone ?? "America/Sao_Paulo";
  const can = (c: Parameters<typeof auth.permissions.has>[0]) => auth.permissions.has(c);
  const blocks = await listBlocks(ctx, id);

  const conflicts = await conflictsOf(ctx, id, q, tz);
  const fmt = (d: Date) => d.toLocaleString("pt-BR", { timeZone: tz, dateStyle: "short", timeStyle: "short" });

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <Header name={court.name} q={q} />

      <DetailsSection court={court} can={can} />
      <ImageSection court={court} can={can} />
      <ScheduleSection court={court} can={can} />
      <BlocksSection court={court} blocks={blocks} conflicts={conflicts} q={q} can={can} tz={tz} fmt={fmt} />
      {can("courts.delete") && <DeleteSection court={court} />}
    </div>
  );
}
