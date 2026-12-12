import Link from "next/link";
import { Button } from "@/components/ui/button";
import { forgotPasswordAction } from "../actions";

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { sent, error } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold">Recuperar senha</h1>
      {sent && <p className="text-sm text-green-700">Se o e-mail existir, enviamos as instruções.</p>}
      {error && <p role="alert" className="text-sm text-red-700">Não foi possível enviar. Tente novamente em alguns minutos.</p>}
      <form action={forgotPasswordAction} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          E-mail
          <input name="email" type="email" required className="rounded border px-3 py-2" />
        </label>
        <Button type="submit">Enviar link</Button>
      </form>
      <Link href="/login" className="text-sm underline">Voltar</Link>
    </>
  );
}
