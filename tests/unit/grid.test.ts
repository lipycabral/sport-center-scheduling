import { describe, expect, it } from "vitest";
import { buildGrid, dayStats, type CalendarColumn } from "@/modules/calendar/grid";

const col = (over: Partial<CalendarColumn> = {}): CalendarColumn => ({ key: "a", label: "A", date: "2031-01-01", courtId: "c", openingMinute: 480, closingMinute: 600, items: [], ...over });
const booking = (startMin: number, endMin: number, id = "b") => ({ id, kind: "booking" as const, startMin, endMin, label: "X", status: "CONFIRMED" });

describe("buildGrid", () => {
  it("emits free cells inside opening hours and closed cells outside", () => {
    const { rows, cells } = buildGrid([col(), col({ openingMinute: 540, closingMinute: 600 })]);
    expect(rows).toEqual([480, 510, 540, 570]);
    expect(cells.map((r) => r.map((c) => c?.kind))).toEqual([["free", "closed"], ["free", "closed"], ["free", "free"], ["free", "free"]]);
  });

  it("spans an item over its rows and leaves null in the covered rows", () => {
    const { cells } = buildGrid([col({ items: [booking(510, 570)] })]);
    expect(cells.map((r) => r[0]?.kind ?? null)).toEqual(["free", "item", null, "free"]);
    expect(cells[1][0]).toMatchObject({ kind: "item", rowSpan: 2 });
  });

  it("aligns items that do not sit on the step and clips to the grid", () => {
    const { cells } = buildGrid([col({ items: [booking(500, 545)] })]);
    expect(cells[0][0]).toMatchObject({ kind: "item", rowSpan: 3 });
    expect(cells[3][0]).toMatchObject({ kind: "free" });
  });

  it("extends the grid for items outside opening hours", () => {
    const { rows, cells } = buildGrid([col({ items: [booking(420, 480)] })]);
    expect(rows[0]).toBe(420);
    expect(cells[0][0]?.kind).toBe("item");
    expect(cells[2][0]?.kind).toBe("free");
  });

  it("handles closed days and empty input", () => {
    expect(buildGrid([])).toEqual({ rows: [], cells: [] });
    expect(buildGrid([col({ openingMinute: null, closingMinute: null })]).rows).toEqual([]);
  });

  it("shows two items in the same column at different times", () => {
    const { cells } = buildGrid([col({ items: [booking(480, 540, "1"), booking(570, 600, "2")] })]);
    expect(cells.map((r) => r[0]?.kind ?? null)).toEqual(["item", null, "free", "item"]);
  });
});

describe("dayStats", () => {
  it("computes occupancy over usable time, excluding blocks", () => {
    const s = dayStats([col({ openingMinute: 480, closingMinute: 720, items: [booking(480, 540), { id: "k", kind: "block", startMin: 540, endMin: 600, label: "MAINTENANCE" }] })]);
    expect(s).toMatchObject({ bookings: 1, bookedMinutes: 60, blockedMinutes: 60, availableMinutes: 240, freeMinutes: 120 });
    expect(s.occupancy).toBeCloseTo(60 / 180);
  });

  it("is zero for closed days", () => {
    expect(dayStats([col({ openingMinute: null, closingMinute: null })])).toMatchObject({ occupancy: 0, freeMinutes: 0 });
  });
});
