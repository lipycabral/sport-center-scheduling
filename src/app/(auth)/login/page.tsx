import Link from "next/link";
import { Button } from "@/components/ui/button";
import { loginAction } from "../actions";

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
      <h1 className="text-2xl font-semibold">Entrar</h1>
      {reset && <p className="text-sm text-green-700">Senha atualizada. Entre com a nova senha.</p>}
      {verified && <p className="text-sm text-green-700">E-mail confirmado. Você já pode entrar.</p>}
      {error && <p role="alert" className="text-sm text-red-700">{MESSAGES[error] ?? "Não foi possível entrar."}</p>}
      <form action={loginAction} className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        <label className="flex flex-col gap-1 text-sm">
          E-mail
          <input name="email" type="email" required autoComplete="username" className="rounded border px-3 py-2" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Senha
          <input name="password" type="password" required autoComplete="current-password" className="rounded border px-3 py-2" />
        </label>
        <Button type="submit">Entrar</Button>
      </form>
      <Link href="/forgot-password" className="text-sm underline">Esqueci minha senha</Link>
    </>
  );
}
