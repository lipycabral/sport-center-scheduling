import { setPasswordAction } from "../actions";
import { Toast } from "@/components/toast";
import { SubmitButton } from "@/components/submit-button";

export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { token = "", error } = await searchParams;
  return (
    <>
      <h1 className="text-3xl font-extrabold tracking-tight">Definir senha</h1>
      {error && (
        <Toast kind="error">
          {error === "BAD_REQUEST" ? "Link inválido ou expirado." : "A senha deve ter de 10 a 128 caracteres."}
        </Toast>
      )}
      <form action={setPasswordAction} className="flex flex-col gap-3">
        <input type="hidden" name="token" value={token} />
        <label className="flex flex-col gap-1 text-sm">
          Nova senha
          <input name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password"  />
        </label>
        <SubmitButton>Salvar senha</SubmitButton>
      </form>
    </>
  );
}
