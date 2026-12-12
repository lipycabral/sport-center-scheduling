import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

beforeAll(() => {
  process.env.DOMAIN_PROVIDER = "vercel";
  process.env.VERCEL_API_TOKEN = "tok";
  process.env.VERCEL_PROJECT_ID = "prj_1";
  process.env.VERCEL_TEAM_ID = "team_1";
});
afterEach(() => vi.unstubAllGlobals());

const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });

describe("Vercel domain provider", () => {
  it("adds a domain, verifies it and reads the DNS configuration", async () => {
    const { domainProvider } = await import("@/infrastructure/vercel/domains");
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push(`${init.method} ${url}`);
      expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
      if (url.includes("/v10/projects/prj_1/domains")) return reply(200, { name: "a.example.com", verified: false });
      if (url.includes("/verify")) return reply(200, { verified: true });
      if (url.includes("/v6/domains/")) return reply(200, { misconfigured: false });
      return reply(500);
    });
    const info = await domainProvider().add("a.example.com");
    expect(info).toMatchObject({ verified: true, misconfigured: false });
    expect(calls).toEqual([
      "POST https://api.vercel.com/v10/projects/prj_1/domains?teamId=team_1",
      "POST https://api.vercel.com/v9/projects/prj_1/domains/a.example.com/verify?teamId=team_1",
      "GET https://api.vercel.com/v6/domains/a.example.com/config?teamId=team_1",
    ]);
  });

  it("reports misconfigured DNS and maps a taken domain to 409", async () => {
    const { domainProvider } = await import("@/infrastructure/vercel/domains");
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.includes("/v6/domains/")) return reply(200, { misconfigured: true });
      if (url.includes("/verify")) return reply(200, { verified: true });
      return reply(200, { verified: true });
    });
    expect(await domainProvider().status("a.example.com")).toMatchObject({ verified: true, misconfigured: true });

    vi.stubGlobal("fetch", async () => reply(409, { error: { code: "domain_already_in_use" } }));
    await expect(domainProvider().add("taken.example.com")).rejects.toMatchObject({ status: 409 });
  });

  it("treats removing an unknown domain as success and surfaces other failures", async () => {
    const { domainProvider } = await import("@/infrastructure/vercel/domains");
    vi.stubGlobal("fetch", async () => reply(404));
    await expect(domainProvider().remove("a.example.com")).resolves.toBeUndefined();
    vi.stubGlobal("fetch", async () => reply(500));
    await expect(domainProvider().remove("a.example.com")).rejects.toThrow();
  });
});
