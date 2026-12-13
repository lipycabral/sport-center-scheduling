import { describe, expect, it } from "vitest";
import { resolvePeriod } from "@/modules/analytics/period";
import { normalizeBrazilianMobile } from "@/shared/utils/phone";

describe("normalizeBrazilianMobile", () => {
  it("accepts national and +55 formats and rejects landlines, short and foreign numbers", () => {
    expect(normalizeBrazilianMobile("(68) 99999-1234")).toBe("+5568999991234");
    expect(normalizeBrazilianMobile("+55 68 99999-1234")).toBe("+5568999991234");
    expect(normalizeBrazilianMobile("5568999991234")).toBe("+5568999991234");
    expect(normalizeBrazilianMobile("68 3222-1234")).toBeNull();
    expect(normalizeBrazilianMobile("556899999123")).toBeNull();
    expect(normalizeBrazilianMobile("55 9999-1234")).toBeNull();
    expect(normalizeBrazilianMobile("")).toBeNull();
  });
});

describe("resolvePeriod custom range", () => {
  const now = new Date("2031-03-12T15:00:00Z");
  const run = (from?: string, to?: string) => resolvePeriod({ range: "custom", from, to }, "America/Manaus", now);
  const custom = (from?: string, to?: string) => Object.assign(() => run(from, to), {
    fails: (message: string) => expect(() => run(from, to)).toThrowError(expect.objectContaining({ details: expect.arrayContaining([expect.objectContaining({ message: expect.stringContaining(message) })]) })),
  });

  it("requires both dates in order", () => {
    custom(undefined, "2031-03-05").fails("Invalid custom period");
    custom("2031-03-05").fails("Invalid custom period");
    custom("2031-03-06", "2031-03-05").fails("Invalid custom period");
    expect(custom("2031-03-05", "2031-03-05")().days).toEqual(["2031-03-05"]);
  });

  it("allows exactly 366 days and refuses 367", () => {
    expect(custom("2030-03-12", "2031-03-12")().days).toHaveLength(366);
    custom("2030-03-11", "2031-03-12").fails("limited to 366 days");
  });
});
