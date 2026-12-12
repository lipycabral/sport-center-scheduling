import { describe, expect, it } from "vitest";
import { accessState } from "@/modules/subscriptions/access";
import { slugify } from "@/modules/tenants/signup";

const day = 86_400_000;
const t0 = new Date("2030-01-15T12:00:00Z");
const trial = (offsetDays: number) => ({
  status: "TRIALING" as const,
  trialEndsAt: new Date(t0.getTime() + offsetDays * day),
  validUntil: null,
});

describe("accessState", () => {
  it("walks trial -> grace -> read only around the deadline", () => {
    expect(accessState(trial(1), t0).phase).toBe("TRIAL");
    expect(accessState(trial(0), t0).phase).toBe("TRIAL");
    expect(accessState(trial(-1), t0).phase).toBe("GRACE");
    expect(accessState(trial(-5), t0).phase).toBe("GRACE");
    expect(accessState(trial(-5.01), t0).phase).toBe("READ_ONLY");
  });

  it("only blocks writes in read only", () => {
    expect(accessState(trial(-3), t0).canWrite).toBe(true);
    expect(accessState(trial(-9), t0).canWrite).toBe(false);
  });

  it("treats an active subscription without end date as open ended", () => {
    const s = accessState({ status: "ACTIVE", trialEndsAt: new Date(0), validUntil: null }, t0);
    expect(s).toMatchObject({ phase: "ACTIVE", canWrite: true, expiresAt: null });
  });

  it("uses validUntil for active subscriptions", () => {
    const active = (d: number) => ({ status: "ACTIVE" as const, trialEndsAt: new Date(0), validUntil: new Date(t0.getTime() + d * day) });
    expect(accessState(active(10), t0).phase).toBe("ACTIVE");
    expect(accessState(active(-2), t0).phase).toBe("GRACE");
    expect(accessState(active(-30), t0).phase).toBe("READ_ONLY");
  });

  it("suspended is read only immediately", () => {
    expect(accessState({ ...trial(30), status: "SUSPENDED" }, t0)).toMatchObject({ phase: "READ_ONLY", canWrite: false });
  });
});

describe("slugify", () => {
  it.each([
    ["Arena São João!", "arena-sao-joao"],
    ["  Quadras & Cia  ", "quadras-cia"],
    ["???", "arena"],
  ])("%s -> %s", (input, expected) => expect(slugify(input)).toBe(expected));
});
