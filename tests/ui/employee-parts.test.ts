import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { EmployeeRow } from "@/app/(admin)/employees/employee-parts";
import { render } from "../support/ui";

const roles = [{ id: "r1", name: "Gerente", systemKey: "MANAGER", description: null }];
const base = { id: "e1", name: "Bia Lima", email: "bia@example.test", phone: null, status: "ACTIVE", roleId: "r1", emailVerifiedAt: new Date(), lastLoginAt: null, createdAt: new Date(), role: { id: "r1", name: "Gerente", systemKey: "MANAGER" }, invitePending: false };
const all = () => true;
const row = (e: Record<string, unknown>, can: (c: string) => boolean = all, self = "someone-else") => render(createElement(EmployeeRow, { e: { ...base, ...e } as never, roles, can, self }));

describe("employee rows", () => {
  it("labels the state and offers only the actions the viewer may use", async () => {
    const active = await row({});
    expect(active).toContain("Ativo");
    expect(active).toContain("Desativar");
    expect(active).toContain("Alterar papel");
    expect(active).not.toContain("Reenviar convite");

    const pending = await row({ invitePending: true, emailVerifiedAt: null, role: null });
    expect(pending).toContain("Convite pendente");
    expect(pending).toContain("Reenviar convite");
    expect(pending).toContain("Sem papel");

    const inactive = await row({ status: "INACTIVE" });
    expect(inactive).toContain("Inativo");
    expect(inactive).toContain("Reativar");
    expect(inactive).not.toContain("data-confirm");

    const mine = await row({}, all, "e1");
    expect(mine).not.toContain("Alterar papel");
    expect(mine).not.toContain("Desativar");

    const readOnly = await row({ invitePending: true }, () => false);
    expect(readOnly).not.toContain("Reenviar convite");
    expect(readOnly).not.toContain("Alterar papel");
    expect(readOnly).not.toContain("Desativar");
  });
});
