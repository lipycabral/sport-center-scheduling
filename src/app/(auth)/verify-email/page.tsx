import { Button } from "@/components/ui/button";
import { verifyEmailAction } from "../actions";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { token = "", error } = await searchParams;
  return (
    <>
      <h1 className="text-3xl font-extrabold tracking-tight">Confirmar e-mail</h1>
      {error && <p role="alert" className="text-sm text-red-700">Link inválido ou expirado.</p>}
      <form action={verifyEmailAction} className="flex flex-col gap-3">
        <input type="hidden" name="token" value={token} />
        <Button type="submit">Confirmar meu e-mail</Button>
      </form>
    </>
  );
}
