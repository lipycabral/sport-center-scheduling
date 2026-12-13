import Link from "next/link";
import { signupAction } from "../actions";
import { Toast } from "@/components/toast";
import { SubmitButton } from "@/components/submit-button";

const TIMEZONES = [
  ["America/Sao_Paulo", "Brasília (UTC-3)"],
  ["America/Manaus", "Amazonas (UTC-4)"],
  ["America/Cuiaba", "Mato Grosso (UTC-4)"],
  ["America/Rio_Branco", "Acre (UTC-5)"],
  ["America/Noronha", "Fernando de Noronha (UTC-2)"],
];

const input = "";

export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { done, error } = await searchParams;
  if (done) {
    return (
      <>
        <h1 className="text-3xl font-extrabold tracking-tight">Quase lá</h1>
        <p className="text-sm">Enviamos um e-mail para confirmar seu cadastro. Abra o link para ativar sua conta.</p>
        <Link href="/login" className="text-sm underline">Ir para o login</Link>
      </>
    );
  }
  return (
    <>
      <h1 className="text-3xl font-extrabold tracking-tight">Criar conta</h1>
      <p className="text-sm">Teste grátis por 14 dias, sem cartão.</p>
      {error && (
        <Toast kind="error">
          {error === "RATE_LIMITED"
            ? "Muitas tentativas. Aguarde um pouco."
            : "Confira os dados. A senha deve ter de 10 a 128 caracteres."}
        </Toast>
      )}
      <form action={signupAction} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Nome do estabelecimento
          <input name="establishmentName" required minLength={2} maxLength={80} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Seu nome
          <input name="ownerName" required minLength={2} maxLength={80} autoComplete="name" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          E-mail
          <input name="email" type="email" required autoComplete="username" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Senha
          <input name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Fuso horário
          <select name="timezone" defaultValue="America/Sao_Paulo" className={input}>
            {TIMEZONES.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <SubmitButton>Criar conta</SubmitButton>
      </form>
      <Link href="/login" className="text-sm underline">Já tenho conta</Link>
    </>
  );
}
