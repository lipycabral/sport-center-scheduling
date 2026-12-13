import { describe, expect, it } from "vitest";
import { repeatDates } from "@/modules/bookings/recurrence";

const dates = (first: string, f: "WEEKLY" | "MONTHLY", n: number) => repeatDates(first, f, n).map((r) => r.date);

describe("repeatDates", () => {
  it("weekly repeats on the same weekday every 7 days, across month and year ends", () => {
    expect(dates("2026-12-17", "WEEKLY", 3)).toEqual(["2026-12-24", "2026-12-31", "2027-01-07"]);
  });

  it("monthly keeps the first Thursday of each following month", () => {
    expect(dates("2026-12-03", "MONTHLY", 4)).toEqual(["2027-01-07", "2027-02-04", "2027-03-04", "2027-04-01"]);
  });

  it("monthly keeps the second and fourth weekday positions", () => {
    expect(dates("2026-12-10", "MONTHLY", 2)).toEqual(["2027-01-14", "2027-02-11"]);
    expect(dates("2026-12-24", "MONTHLY", 2)).toEqual(["2027-01-28", "2027-02-25"]);
  });

  it("monthly reports months that do not have the 5th weekday and keeps the others", () => {
    expect(repeatDates("2026-12-31", "MONTHLY", 5)).toEqual([
      { date: null, month: "2027-01", nth: 5, weekday: 4 },
      { date: null, month: "2027-02", nth: 5, weekday: 4 },
      { date: null, month: "2027-03", nth: 5, weekday: 4 },
      { date: "2027-04-29" },
      { date: null, month: "2027-05", nth: 5, weekday: 4 },
    ]);
  });

  it("returns exactly the requested number of repeats and none for zero", () => {
    expect(repeatDates("2026-12-03", "WEEKLY", 52)).toHaveLength(52);
    expect(repeatDates("2026-12-03", "MONTHLY", 0)).toEqual([]);
  });
});
