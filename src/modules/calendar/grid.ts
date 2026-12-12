export type CalendarItem = {
  id: string;
  kind: "booking" | "block";
  startMin: number;
  endMin: number;
  label: string;
  status?: string;
};

export type CalendarColumn = {
  key: string;
  label: string;
  date: string;
  courtId: string;
  openingMinute: number | null;
  closingMinute: number | null;
  items: CalendarItem[];
};

export type Cell =
  | { kind: "free"; startMin: number }
  | { kind: "closed" }
  | { kind: "item"; item: CalendarItem; rowSpan: number };

export const STEP = 30;

export function buildGrid(columns: CalendarColumn[], step = STEP) {
  const bounds = columns.flatMap((c) => [
    ...(c.openingMinute !== null && c.closingMinute !== null ? [c.openingMinute, c.closingMinute] : []),
    ...c.items.flatMap((i) => [i.startMin, i.endMin]),
  ]);
  if (bounds.length === 0) return { rows: [] as number[], cells: [] as (Cell | null)[][] };

  const first = Math.floor(Math.min(...bounds) / step) * step;
  const last = Math.min(1440, Math.ceil(Math.max(...bounds) / step) * step);
  const rows: number[] = [];
  for (let m = first; m < last; m += step) rows.push(m);

  const perColumn = columns.map((col) => {
    const sorted = [...col.items].sort((a, b) => a.startMin - b.startMin);
    const cells: (Cell | null)[] = [];
    let cursor = 0;
    for (let r = 0; r < rows.length; r++) {
      if (r < cursor) {
        cells.push(null);
        continue;
      }
      const m = rows[r];
      const item = sorted.find((i) => i.startMin < m + step && i.endMin > m);
      if (item) {
        const endRow = Math.max(r + 1, rows.findIndex((x) => x >= item.endMin) === -1 ? rows.length : rows.findIndex((x) => x >= item.endMin));
        const span = Math.min(endRow, rows.length) - r;
        cells.push({ kind: "item", item, rowSpan: span });
        cursor = r + span;
      } else if (col.openingMinute !== null && col.closingMinute !== null && m >= col.openingMinute && m + step <= col.closingMinute) {
        cells.push({ kind: "free", startMin: m });
      } else {
        cells.push({ kind: "closed" });
      }
    }
    return cells;
  });

  return { rows, cells: rows.map((_, r) => perColumn.map((c) => c[r])) };
}

export function dayStats(columns: CalendarColumn[]) {
  let available = 0;
  let booked = 0;
  let blocked = 0;
  let bookings = 0;
  for (const c of columns) {
    if (c.openingMinute !== null && c.closingMinute !== null) available += c.closingMinute - c.openingMinute;
    for (const i of c.items) {
      const minutes = i.endMin - i.startMin;
      if (i.kind === "booking") {
        booked += minutes;
        bookings++;
      } else {
        blocked += minutes;
      }
    }
  }
  const usable = Math.max(0, available - blocked);
  return { bookings, bookedMinutes: booked, blockedMinutes: blocked, availableMinutes: available, freeMinutes: Math.max(0, usable - booked), occupancy: usable === 0 ? 0 : Math.min(1, booked / usable) };
}
