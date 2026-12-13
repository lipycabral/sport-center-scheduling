import { describe, expect, it, vi } from "vitest";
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

  it("strips http as well as https and anything after the host", () => {
    expect(normalizeDomain("http://agenda.arena.com.br")).toBe("agenda.arena.com.br");
    expect(normalizeDomain("agenda.arena.com.br#top")).toBe("agenda.arena.com.br");
    expect(normalizeDomain("agenda.arena.com.br?x=1")).toBe("agenda.arena.com.br");
    expect(() => normalizeDomain("ftp://agenda.arena.com.br")).toThrow();
  });

  it("rejects subdomains of the platform host only when the platform is a real domain", async () => {
    const prior = process.env.APP_URL;
    process.env.APP_URL = "https://app.example.org";
    vi.resetModules();
    try {
      const { normalizeDomain: fresh } = await import("@/modules/domains/service");
      expect(() => fresh("app.example.org")).toThrow();
      expect(() => fresh("tenant.app.example.org")).toThrow();
      expect(fresh("tenant.example.org")).toBe("tenant.example.org");
      expect(() => fresh("x.localhost")).not.toThrow();
    } finally {
      process.env.APP_URL = prior;
      vi.resetModules();
    }
  });
});
