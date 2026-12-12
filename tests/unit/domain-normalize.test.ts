import { describe, expect, it } from "vitest";
import { normalizeDomain } from "@/modules/domains/service";

describe("normalizeDomain", () => {
  it("cleans protocol, case, path and trailing dot", () => {
    expect(normalizeDomain(" HTTPS://Agenda.Arena.com.br/book?x=1 ")).toBe("agenda.arena.com.br");
    expect(normalizeDomain("arena.com.br.")).toBe("arena.com.br");
  });

  it.each(["localhost", "192.168.0.1", "no_dots", "a..b.com", "-bad.com", "exa mple.com", "localhost:3000", ""])(
    "rejects %s",
    (input) => expect(() => normalizeDomain(input)).toThrow(),
  );

  it("rejects the platform host but allows .localhost tenants outside production", () => {
    expect(() => normalizeDomain("localhost")).toThrow();
    expect(() => normalizeDomain("tenant.localhost")).not.toThrow();
  });
});
