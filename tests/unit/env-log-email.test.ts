import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

const fresh = async () => {
  vi.resetModules();
  return import("@/lib/env");
};

describe("env", () => {
  it("returns a cached, parsed configuration with defaults", async () => {
    const { env } = await fresh();
    const first = env();
    expect(first.JWT_KEY_ID).toBe("k1");
    expect(env()).toBe(first);
  });

  it("warns once about every non final production setting", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "http://localhost:3000");
    vi.stubEnv("EMAIL_TRANSPORT", "memory");
    vi.stubEnv("STORAGE_DRIVER", "local");
    vi.stubEnv("DOMAIN_PROVIDER", "fake");
    vi.stubEnv("CRON_SECRET", undefined);
    const { env } = await fresh();
    env();
    env();
    expect(warn).toHaveBeenCalledTimes(1);
    const issues = JSON.parse(warn.mock.calls[0][0] as string).issues as string[];
    expect(issues).toEqual(["EMAIL_TRANSPORT is not resend", "STORAGE_DRIVER is not supabase", "DOMAIN_PROVIDER is not vercel", "CRON_SECRET is missing", "APP_URL is not https"]);
  });

  it("stays quiet when production is fully configured and rejects invalid values", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "https://app.example.com");
    vi.stubEnv("EMAIL_TRANSPORT", "resend");
    vi.stubEnv("STORAGE_DRIVER", "supabase");
    vi.stubEnv("DOMAIN_PROVIDER", "vercel");
    vi.stubEnv("CRON_SECRET", "a-long-enough-secret-123");
    const { env } = await fresh();
    env();
    expect(warn).not.toHaveBeenCalled();

    vi.stubEnv("DATABASE_URL", "not-a-url");
    const broken = await fresh();
    expect(() => broken.env()).toThrow();
  });
});

describe("log", () => {
  it("writes one JSON line per level and shapes errors", async () => {
    const { log, errorFields } = await import("@/shared/log");
    const info = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    log.info("a", { k: 1 });
    log.warn("b");
    log.error("c");
    expect(JSON.parse(info.mock.calls[0][0] as string)).toMatchObject({ level: "info", msg: "a", k: 1 });
    expect(JSON.parse(warn.mock.calls[0][0] as string)).toMatchObject({ level: "warn", msg: "b" });
    expect(JSON.parse(error.mock.calls[0][0] as string)).toMatchObject({ level: "error", msg: "c" });
    expect(errorFields(new TypeError("boom"))).toMatchObject({ error: "TypeError", message: "boom" });
    expect(errorFields("plain")).toEqual({ error: "plain" });
  });
});

describe("email transports", () => {
  const message = { to: "a@example.test", subject: "Hi", text: "Body" };

  it("keeps messages in memory, logs them or sends through Resend", async () => {
    vi.stubEnv("EMAIL_TRANSPORT", "memory");
    const memory = await import("@/infrastructure/email");
    await memory.sendEmail(message);
    expect(memory.outbox).toContainEqual(message);

    vi.resetModules();
    vi.stubEnv("EMAIL_TRANSPORT", "log");
    const info = vi.spyOn(console, "log").mockImplementation(() => undefined);
    await (await import("@/infrastructure/email")).sendEmail(message);
    expect(JSON.parse(info.mock.calls[0][0] as string)).toMatchObject({ msg: "email", to: message.to });

    vi.resetModules();
    vi.stubEnv("EMAIL_TRANSPORT", "resend");
    vi.stubEnv("RESEND_API_KEY", "re_test");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const resend = await import("@/infrastructure/email");
    await resend.sendEmail(message);
    expect(fetchMock).toHaveBeenCalledWith("https://api.resend.com/emails", expect.objectContaining({ method: "POST", headers: expect.objectContaining({ Authorization: "Bearer re_test" }) }));

    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    fetchMock.mockResolvedValue({ ok: false, status: 422 });
    await expect(resend.sendEmail(message)).rejects.toThrow("email provider responded 422");
    expect(error).toHaveBeenCalled();
  });
});
