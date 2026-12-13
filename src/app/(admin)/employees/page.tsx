import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { listEmployees, listRoles } from "@/modules/employees/service";

const MESSAGES: Record<string, string> = { invited: "Convite enviado.", updated: "Papel atualizado.", deactivated: "Funcionário desativado.", activated: "Funcionário reativado.", resent: "Convite reenviado." };
const ERRORS: Record<string, string> = {
  CONFLICT: "E-mail já cadastrado, ou o estabelecimento precisa de ao menos um Super Admin ativo.",
  VALIDATION_ERROR: "Confira nome, e-mail e papel.",
  FORBIDDEN: "Ação não permitida (papel acima do seu, ou sobre você mesmo).",
  NOT_FOUND: "Funcionário não encontrado.",
  SUBSCRIPTION_READ_ONLY: "Assinatura vencida: o painel está somente leitura.",
};
import { EmployeeRow, InviteSection } from "./employee-parts";
import { Toast } from "@/components/toast";

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("users.view")) redirect("/");
  const ctx = requirePermission(auth, "users.view");
  const q = await searchParams;
  const [employees, roles] = await Promise.all([listEmployees(ctx), listRoles(ctx)]);
  const can = (c: string) => auth.permissions.has(c);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Funcionários</h1>
      {q.ok && <Toast kind="success">{MESSAGES[q.ok] ?? "Feito."}</Toast>}
      {q.error && <Toast kind="error">{ERRORS[q.error] ?? "Não foi possível concluir."}</Toast>}
      <ul className="flex flex-col gap-2">
        {employees.map((e) => (<EmployeeRow key={e.id} e={e} roles={roles} can={can} self={auth.userId} />))}
      </ul>
      {can("users.create") && <InviteSection roles={roles} />}
    </div>
  );
}
