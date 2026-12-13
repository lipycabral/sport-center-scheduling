import Link from "next/link";
import { loginAction } from "../actions";
import { Toast } from "@/components/toast";
import { SubmitButton } from "@/components/submit-button";

const MESSAGES: Record<string, string> = {
  UNAUTHORIZED: "E-mail ou senha inválidos.",
  FORBIDDEN: "Acesso indisponível. Confirme seu e-mail ou fale com o administrador.",
  RATE_LIMITED: "Muitas tentativas. Aguarde alguns minutos.",
  VALIDATION_ERROR: "Preencha e-mail e senha.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { error, next = "/", reset, verified } = await searchParams;
  return (
    <>
      <h1 className="text-3xl font-extrabold tracking-tight">Entrar</h1>
      {reset && <Toast kind="success">Senha atualizada. Entre com a nova senha.</Toast>}
      {verified && <Toast kind="success">E-mail confirmado. Você já pode entrar.</Toast>}
      {error && <Toast kind="error">{MESSAGES[error] ?? "Não foi possível entrar."}</Toast>}
      <form action={loginAction} className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        <label className="flex flex-col gap-1 text-sm">
          E-mail
          <input name="email" type="email" required autoComplete="username"  />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Senha
          <input name="password" type="password" required autoComplete="current-password"  />
        </label>
        <SubmitButton>Entrar</SubmitButton>
      </form>
      <Link href="/forgot-password" className="text-sm underline">Esqueci minha senha</Link>
    </>
  );
}
