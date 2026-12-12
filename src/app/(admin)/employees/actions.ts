"use server";

import { runAction } from "@/modules/auth/action";
import { inviteEmployee, resendInvite, setEmployeeStatus, updateEmployee } from "@/modules/employees/service";
import { parseId } from "@/shared/utils/ids";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");

export async function inviteEmployeeAction(form: FormData) {
  await runAction(
    ["users.create"],
    (ctx) => inviteEmployee(ctx, { name: text(form, "name"), email: text(form, "email"), phone: text(form, "phone"), roleId: text(form, "roleId") }),
    () => "/employees?ok=invited",
    (err) => `/employees?error=${err.code}`,
  );
}

export async function changeRoleAction(form: FormData) {
  const id = parseId(text(form, "id"));
  await runAction(["users.update"], (ctx) => updateEmployee(ctx, id, { roleId: text(form, "roleId") }), () => "/employees?ok=updated", (err) => `/employees?error=${err.code}`);
}

export async function setStatusAction(form: FormData) {
  const id = parseId(text(form, "id"));
  const status = text(form, "status") === "ACTIVE" ? "ACTIVE" : "INACTIVE";
  await runAction(["users.deactivate"], (ctx) => setEmployeeStatus(ctx, id, status), () => `/employees?ok=${status === "ACTIVE" ? "activated" : "deactivated"}`, (err) => `/employees?error=${err.code}`);
}

export async function resendInviteAction(form: FormData) {
  const id = parseId(text(form, "id"));
  await runAction(["users.create"], (ctx) => resendInvite(ctx, id), () => "/employees?ok=resent", (err) => `/employees?error=${err.code}`);
}
