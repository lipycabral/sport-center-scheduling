import { Button } from "@/components/ui/button";
import type { listEmployees, listRoles } from "@/modules/employees/service";
import { changeRoleAction, inviteEmployeeAction, resendInviteAction, setStatusAction } from "./actions";

const field = "rounded border px-2 py-1 text-sm";

type Employee = Awaited<ReturnType<typeof listEmployees>>[number];
type Roles = Awaited<ReturnType<typeof listRoles>>;
type Can = (code: string) => boolean;

function statusLabel(e: Employee) {
  if (e.status !== "ACTIVE") return "Inativo";
  return e.invitePending ? "Convite pendente" : "Ativo";
}

export function RowActions({ e, roles, can, self }: { e: Employee; roles: Roles; can: Can; self: string }) {
  return (
  <span className="flex flex-wrap items-center gap-2">
    {can("users.update") && e.id !== self && (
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
    {can("users.deactivate") && e.id !== self && (
      <form action={setStatusAction}>
        <input type="hidden" name="id" value={e.id} />
        <input type="hidden" name="status" value={e.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"} />
        <Button type="submit" variant="outline" size="sm">{e.status === "ACTIVE" ? "Desativar" : "Reativar"}</Button>
      </form>
    )}
  </span>
  );
}

export function EmployeeRow({ e, roles, can, self }: { e: Employee; roles: Roles; can: Can; self: string }) {
  return (
    <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-sm">
      <span>
        <span className="font-medium">{e.name}</span> · {e.email} · {e.role?.name ?? "Sem papel"} · {statusLabel(e)}
      </span>
    <RowActions e={e} roles={roles} can={can} self={self} />
    </li>
  );
}

export function InviteSection({ roles }: { roles: Roles }) {
  return (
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
  );
}
