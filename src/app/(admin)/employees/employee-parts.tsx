import type { listEmployees, listRoles } from "@/modules/employees/service";
import { changeRoleAction, inviteEmployeeAction, resendInviteAction, setStatusAction } from "./actions";
import { SubmitButton } from "@/components/submit-button";

const field = "";

type Employee = Awaited<ReturnType<typeof listEmployees>>[number];
type Roles = Awaited<ReturnType<typeof listRoles>>;
type Can = (code: string) => boolean;

function statusLabel(e: Employee) {
  if (e.status !== "ACTIVE") return "Inativo";
  return e.invitePending ? "Convite pendente" : "Ativo";
}

const statusConfirm = (status: string) =>
  status === "ACTIVE" ? { "data-confirm": "Desativar este funcionário? Ele perde o acesso na hora.", "data-confirm-label": "Desativar" } : {};

export function RowActions({ e, roles, can, self }: { e: Employee; roles: Roles; can: Can; self: string }) {
  return (
  <span className="flex flex-wrap items-center gap-2">
    {can("users.update") && e.id !== self && (
      <form action={changeRoleAction} className="flex items-center gap-1">
        <input type="hidden" name="id" value={e.id} />
        <select name="roleId" defaultValue={e.roleId ?? ""} className="!w-40" aria-label={`Papel de ${e.name}`}>
          {roles.map((r) => (<option key={r.id} value={r.id}>{r.name}</option>))}
        </select>
        <SubmitButton variant="outline" size="sm">Alterar papel</SubmitButton>
      </form>
    )}
    {can("users.create") && e.invitePending && (
      <form action={resendInviteAction}>
        <input type="hidden" name="id" value={e.id} />
        <SubmitButton variant="outline" size="sm">Reenviar convite</SubmitButton>
      </form>
    )}
    {can("users.deactivate") && e.id !== self && (
      <form action={setStatusAction}>
        <input type="hidden" name="id" value={e.id} />
        <input type="hidden" name="status" value={e.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"} />
        <SubmitButton variant="outline" size="sm" {...statusConfirm(e.status)}>{e.status === "ACTIVE" ? "Desativar" : "Reativar"}</SubmitButton>
      </form>
    )}
  </span>
  );
}

export function EmployeeRow({ e, roles, can, self }: { e: Employee; roles: Roles; can: Can; self: string }) {
  return (
    <li key={e.id} className="card flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className="font-semibold">{e.name}</span>
          <span className={`pill ${e.status !== "ACTIVE" ? "pill-cancelled" : e.invitePending ? "pill-no_show" : "pill-completed"}`}>{statusLabel(e)}</span>
        </span>
        <span className="truncate text-muted-foreground">{e.email} · {e.role?.name ?? "Sem papel"}</span>
      </span>
    <RowActions e={e} roles={roles} can={can} self={self} />
    </li>
  );
}

export function InviteSection({ roles }: { roles: Roles }) {
  return (
      <section className="panel flex flex-col gap-3">
        <h2>Convidar funcionário</h2>
        <form action={inviteEmployeeAction} className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Nome<input name="name" required minLength={2} className={field} /></label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">E-mail<input name="email" type="email" required className={field} /></label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Papel
            <select name="roleId" required className={field}>
              {roles.map((r) => (<option key={r.id} value={r.id}>{r.name}</option>))}
            </select>
          </label>
          <SubmitButton size="sm">Enviar convite</SubmitButton>
        </form>
      </section>
  );
}
