import { Button } from "@/components/ui/button";
import { setPasswordAction } from "../actions";

export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { token = "", error } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold">Definir senha</h1>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error === "BAD_REQUEST" ? "Link inválido ou expirado." : "A senha deve ter de 10 a 128 caracteres."}
        </p>
      )}
      <form action={setPasswordAction} className="flex flex-col gap-3">
        <input type="hidden" name="token" value={token} />
        <label className="flex flex-col gap-1 text-sm">
          Nova senha
          <input name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" className="rounded border px-3 py-2" />
        </label>
        <Button type="submit">Salvar senha</Button>
      </form>
    </>
  );
}
