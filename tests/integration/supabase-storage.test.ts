import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

beforeAll(() => {
  process.env.STORAGE_DRIVER = "supabase";
  process.env.SUPABASE_URL = "https://proj.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
  process.env.SUPABASE_BUCKET = "media";
});
afterEach(() => vi.unstubAllGlobals());

describe("supabase storage driver", () => {
  it("uploads with the service key and returns the public URL, then deletes by URL", async () => {
    const { storage } = await import("@/infrastructure/storage");
    const calls: { url: string; method: string; auth: string; type?: string }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const h = init.headers as Record<string, string>;
      calls.push({ url, method: String(init.method), auth: h.Authorization, type: h["Content-Type"] });
      return new Response("{}", { status: 200 });
    });
    const url = await storage().put("t1/courts/a.png", new Uint8Array([1]), "image/png");
    expect(url).toBe("https://proj.supabase.co/storage/v1/object/public/media/t1/courts/a.png");
    await storage().remove(url);
    await storage().remove("https://elsewhere.example/x.png");
    expect(calls).toEqual([
      { url: "https://proj.supabase.co/storage/v1/object/media/t1/courts/a.png", method: "POST", auth: "Bearer service-key", type: "image/png" },
      { url: "https://proj.supabase.co/storage/v1/object/media/t1/courts/a.png", method: "DELETE", auth: "Bearer service-key", type: undefined },
    ]);
  });

  it("surfaces upload failures", async () => {
    const { storage } = await import("@/infrastructure/storage");
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 500 }));
    await expect(storage().put("k.png", new Uint8Array([1]), "image/png")).rejects.toThrow();
  });
});
