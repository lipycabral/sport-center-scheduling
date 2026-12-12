import { describe, expect, it } from "vitest";
import { resolvePeriod } from "@/modules/analytics/period";
import { toCsv } from "@/modules/analytics/reports";

const TZ = "America/Manaus";
const now = new Date("2031-03-15T15:00:00Z");
const p = (range: "today" | "7d" | "30d" | "month" | "last_month" | "custom", extra: { from?: string; to?: string } = {}) => resolvePeriod({ range, ...extra }, TZ, now);

describe("resolvePeriod", () => {
  it("resolves the presets in the establishment timezone", () => {
    expect(p("today")).toMatchObject({ from: "2031-03-15", to: "2031-03-15" });
    expect(p("7d")).toMatchObject({ from: "2031-03-09", to: "2031-03-15" });
    expect(p("30d").days).toHaveLength(30);
    expect(p("month")).toMatchObject({ from: "2031-03-01", to: "2031-03-31" });
    expect(p("last_month")).toMatchObject({ from: "2031-02-01", to: "2031-02-28" });
  });

  it("uses the local day near midnight", () => {
    expect(resolvePeriod({ range: "today" }, TZ, new Date("2031-03-16T02:00:00Z")).from).toBe("2031-03-15");
  });

  it("builds the previous window with the same length", () => {
    const period = p("7d");
    expect(period.previous).toMatchObject({ from: "2031-03-02", to: "2031-03-08" });
    expect(period.previous.days).toHaveLength(7);
    expect(p("last_month").previous.days).toHaveLength(28);
  });

  it("validates custom periods", () => {
    expect(p("custom", { from: "2031-01-01", to: "2031-01-31" }).days).toHaveLength(31);
    expect(() => p("custom")).toThrow();
    expect(() => p("custom", { from: "2031-02-01", to: "2031-01-01" })).toThrow();
    expect(() => p("custom", { from: "2030-01-01", to: "2031-12-31" })).toThrow();
  });
});

describe("toCsv", () => {
  const report = { type: "bookings" as const, title: "t", columns: [{ key: "a", label: "Nome" }, { key: "b", label: "Valor" }], rows: [{ a: "=HYPERLINK(\"x\")", b: 12.5 }, { a: "Ana; \"Maria\"", b: 3 }, { a: "+55", b: 0 }] };
  const csv = toCsv(report);

  it("starts with a BOM, uses semicolons and a decimal comma", () => {
    expect(csv.startsWith("﻿Nome;Valor\r\n")).toBe(true);
    expect(csv).toContain(";12,5\r\n");
  });

  it("neutralises spreadsheet formulas and quotes special characters", () => {
    expect(csv).toContain("\"'=HYPERLINK(\"\"x\"\")\";12,5");
    expect(csv).toContain("'+55;0");
    expect(csv).toContain('"Ana; ""Maria""";3');
  });
});
