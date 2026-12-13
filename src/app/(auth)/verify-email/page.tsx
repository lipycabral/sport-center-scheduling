import { verifyEmailAction } from "../actions";
import { Toast } from "@/components/toast";
import { SubmitButton } from "@/components/submit-button";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { token = "", error } = await searchParams;
  return (
    <>
      <h1 className="text-3xl font-extrabold tracking-tight">Confirmar e-mail</h1>
      {error && <Toast kind="error">Link inválido ou expirado.</Toast>}
      <form action={verifyEmailAction} className="flex flex-col gap-3">
        <input type="hidden" name="token" value={token} />
        <SubmitButton>Confirmar meu e-mail</SubmitButton>
      </form>
    </>
  );
}
