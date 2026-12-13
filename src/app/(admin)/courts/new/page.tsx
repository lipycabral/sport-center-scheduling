import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { pageAuth } from "@/modules/auth/server";
import { createCourtAction } from "../actions";
import { CourtFields } from "../court-form";
import { COURT_ERRORS } from "../error-messages";

export default async function NewCourtPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("courts.create")) redirect("/courts");
  const { error } = await searchParams;
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Nova quadra</h1>
      {error && <p role="alert" className="text-sm text-red-700">{COURT_ERRORS[error] ?? "Não foi possível salvar."}</p>}
      <form action={createCourtAction} className="flex flex-col gap-4">
        <CourtFields />
        <Button type="submit" className="self-start">Criar quadra</Button>
      </form>
    </div>
  );
}
