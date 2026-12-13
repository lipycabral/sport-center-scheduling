import { describe, expect, it } from "vitest";
import { decodeSkipped, encodeSkipped, parseRecurrence, recurrenceQuery, recurrenceSummary, skippedLine } from "@/shared/utils/recurrence-labels";

describe("skipped dates in the URL", () => {
  it("round-trips dates and months with their reasons", () => {
    const skipped = [
      { date: null, month: "2031-06", reason: "NO_SUCH_DATE" },
      { date: "2031-04-21", month: "2031-04", reason: "CONFLICT" },
    ];
    expect(decodeSkipped(encodeSkipped(skipped))).toEqual([
      { key: "2031-06", reason: "NO_SUCH_DATE" },
      { key: "2031-04-21", reason: "CONFLICT" },
    ]);
  });

  it("drops malformed entries and caps how many it reads", () => {
    expect(decodeSkipped(undefined)).toEqual([]);
    expect(decodeSkipped("x,2031-04-21,2031-04-21.conflict,<script>.A,2031-04-21.TOO_FAR")).toEqual([{ key: "2031-04-21", reason: "TOO_FAR" }]);
    expect(decodeSkipped(Array.from({ length: 100 }, () => "2031-04-21.CONFLICT").join(","))).toHaveLength(60);
  });
});

describe("skippedLine", () => {
  it("names the missing month and weekday position", () => {
    expect(skippedLine("2031-06", "NO_SUCH_DATE", 5, 4)).toBe("junho de 2031: não tem a 5ª quinta-feira do mês.");
  });

  it("formats a date with a readable reason and falls back for unknown ones", () => {
    expect(skippedLine("2031-04-21", "TOO_FAR", 3, 1)).toBe("21/04/2031: além do prazo máximo para reservar.");
    expect(skippedLine("2031-04-21", "LIMIT", 3, 1)).toBe("21/04/2031: limite de reservas ativas atingido.");
    expect(skippedLine("2031-04-21", "WHATEVER", 3, 1)).toBe("21/04/2031: não foi possível reservar.");
  });
});

describe("recurrenceSummary", () => {
  it("describes weekly and monthly series with singular and plural counts", () => {
    expect(recurrenceSummary("WEEKLY", 1, "2031-03-13", "19:00")).toBe("Toda quinta-feira às 19:00, por mais 1 semana (2 reservas no total).");
    expect(recurrenceSummary("MONTHLY", 3, "2031-03-13", "")).toBe("Todo mês na 2ª quinta-feira do mês, por mais 3 meses (4 reservas no total).");
  });

  it("warns that months without a 5th weekday are skipped and tolerates an empty date", () => {
    expect(recurrenceSummary("MONTHLY", 2, "2031-07-31", "")).toContain("Meses sem a 5ª ocorrência serão avisados e pulados.");
    expect(recurrenceSummary("WEEKLY", 2, "", "")).toBe("Toda semana, por mais 2 semanas (3 reservas no total).");
  });
});

describe("recurrence in the query string", () => {
  it("accepts only the known frequencies and clamps the repeats", () => {
    expect(parseRecurrence({ recurrence: "DAILY" }, 8)).toBeNull();
    expect(parseRecurrence({}, 8)).toBeNull();
    expect(parseRecurrence({ recurrence: "WEEKLY", repeats: "99" }, 8)).toEqual({ frequency: "WEEKLY", repeats: 8 });
    expect(parseRecurrence({ recurrence: "MONTHLY", repeats: "-3" }, 8)).toEqual({ frequency: "MONTHLY", repeats: 1 });
    expect(parseRecurrence({ recurrence: "MONTHLY", repeats: "abc" }, 8)).toEqual({ frequency: "MONTHLY", repeats: 4 });
  });

  it("builds the query part only when there is a recurrence", () => {
    expect(recurrenceQuery(null)).toBe("");
    expect(recurrenceQuery({ frequency: "WEEKLY", repeats: 2 })).toBe("&recurrence=WEEKLY&repeats=2");
  });
});
