import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { listEmployees, listRoles } from "@/modules/employees/service";
import { changeRoleAction, inviteEmployeeAction, resendInviteAction, setStatusAction } from "./actions";

const MESSAGES: Record<string, string> = { invited: "Convite enviado.", updated: "Papel atualizado.", deactivated: "Funcionário desativado.", activated: "Funcionário reativado.", resent: "Convite reenviado." };
const ERRORS: Record<string, string> = {
  CONFLICT: "E-mail já cadastrado, ou o estabelecimento precisa de ao menos um Super Admin ativo.",
  VALIDATION_ERROR: "Confira nome, e-mail e papel.",
  FORBIDDEN: "Ação não permitida (papel acima do seu, ou sobre você mesmo).",
  NOT_FOUND: "Funcionário não encontrado.",
  SUBSCRIPTION_READ_ONLY: "Assinatura vencida: o painel está somente leitura.",
};
const field = "rounded border px-2 py-1 text-sm";

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("users.view")) redirect("/");
  const ctx = requirePermission(auth, "users.view");
  const q = await searchParams;
  const [employees, roles] = await Promise.all([listEmployees(ctx), listRoles(ctx)]);
  const can = (c: Parameters<typeof auth.permissions.has>[0]) => auth.permissions.has(c);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Funcionários</h1>
      {q.ok && <p className="text-sm text-green-700">{MESSAGES[q.ok] ?? "Feito."}</p>}
      {q.error && <p role="alert" className="text-sm text-red-700">{ERRORS[q.error] ?? "Não foi possível concluir."}</p>}
      <ul className="flex flex-col gap-2">
        {employees.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-sm">
            <span>
              <span className="font-medium">{e.name}</span> · {e.email} · {e.role?.name ?? "Sem papel"} · {e.status === "ACTIVE" ? (e.invitePending ? "Convite pendente" : "Ativo") : "Inativo"}
            </span>
            <span className="flex flex-wrap items-center gap-2">
              {can("users.update") && e.id !== auth.userId && (
                <form action={changeRoleAction} className="flex items-center gap-1">
                  <input type="hidden" name="id" value={e.id} />
                  <select name="roleId" defaultValue={e.roleId ?? ""} className={field} aria-label={`Papel de ${e.name}`}>
                    {roles.map((r) => (<option key={r.id} value={r.id}>{r.name}</option>))}
                  </select>
                  <Button type="submit" variant="outline" size="sm">Alterar papel</Button>
                </form>
              )}
              {can("users.create") && e.invitePending && (
                <form action={resendInviteAction}>
                  <input type="hidden" name="id" value={e.id} />
                  <Button type="submit" variant="outline" size="sm">Reenviar convite</Button>
                </form>
              )}
              {can("users.deactivate") && e.id !== auth.userId && (
                <form action={setStatusAction}>
                  <input type="hidden" name="id" value={e.id} />
                  <input type="hidden" name="status" value={e.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"} />
                  <Button type="submit" variant="outline" size="sm">{e.status === "ACTIVE" ? "Desativar" : "Reativar"}</Button>
                </form>
              )}
            </span>
          </li>
        ))}
      </ul>
      {can("users.create") && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">Convidar funcionário</h2>
          <form action={inviteEmployeeAction} className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col text-xs">Nome<input name="name" required minLength={2} className={field} /></label>
            <label className="flex flex-col text-xs">E-mail<input name="email" type="email" required className={field} /></label>
            <label className="flex flex-col text-xs">Papel
              <select name="roleId" required className={field}>
                {roles.map((r) => (<option key={r.id} value={r.id}>{r.name}</option>))}
              </select>
            </label>
            <Button type="submit" size="sm">Enviar convite</Button>
          </form>
        </section>
      )}
    </div>
  );
}
