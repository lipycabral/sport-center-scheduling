import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/v1/health/route";
import { handle } from "@/shared/http/handler";
import { conflict } from "@/shared/errors/app-error";
import { z } from "zod";

describe("api envelope", () => {
  it("returns ok envelope", async () => {
    const res = await GET(new Request("http://x/api/v1/health"), undefined);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { status: "ok" }, meta: {}, error: null });
  });

  it("maps AppError to its status", async () => {
    const res = await handle(async () => { throw conflict("slot taken"); })(new Request("http://x"), undefined);
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("CONFLICT");
  });

  it("maps ZodError to 422", async () => {
    const res = await handle(async () => { z.string().parse(1); return Response.json({}); })(new Request("http://x"), undefined);
    expect(res.status).toBe(422);
  });

  it("hides unexpected errors behind 500", async () => {
    const res = await handle(async () => { throw new Error("secret"); })(new Request("http://x"), undefined);
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("secret");
  });
});
