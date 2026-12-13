import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { createCourtAction } from "../actions";
import { CourtFields } from "../court-form";
import { COURT_ERRORS } from "../error-messages";
import { Toast } from "@/components/toast";
import { SubmitButton } from "@/components/submit-button";

export default async function NewCourtPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("courts.create")) redirect("/courts");
  const { error } = await searchParams;
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Nova quadra</h1>
      {error && <Toast kind="error">{COURT_ERRORS[error] ?? "Não foi possível salvar."}</Toast>}
      <form action={createCourtAction} className="panel flex flex-col gap-5">
        <CourtFields />
        <SubmitButton className="self-start">Criar quadra</SubmitButton>
      </form>
    </div>
  );
}
