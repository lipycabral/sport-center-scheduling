import Link from "next/link";
import { forgotPasswordAction } from "../actions";
import { Toast } from "@/components/toast";
import { SubmitButton } from "@/components/submit-button";

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { sent, error } = await searchParams;
  return (
    <>
      <h1 className="text-3xl font-extrabold tracking-tight">Recuperar senha</h1>
      {sent && <Toast kind="success">Se o e-mail existir, enviamos as instruções.</Toast>}
      {error && <Toast kind="error">Não foi possível enviar. Tente novamente em alguns minutos.</Toast>}
      <form action={forgotPasswordAction} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          E-mail
          <input name="email" type="email" required  />
        </label>
        <SubmitButton>Enviar link</SubmitButton>
      </form>
      <Link href="/login" className="text-sm underline">Voltar</Link>
    </>
  );
}
