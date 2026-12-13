import { addDays, weekdayOf } from "@/shared/utils/time";

export type Frequency = "WEEKLY" | "MONTHLY";
export type Repeat = { date: string } | { date: null; month: string; nth: number; weekday: number };

export const MAX_REPEATS = 52;

const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

// Monthly keeps the same "nth weekday" of the first booking (e.g. 1st Thursday); a month without it yields no date.
export function repeatDates(first: string, frequency: Frequency, repeats: number): Repeat[] {
  const [year, month, day] = first.split("-").map(Number);
  const weekday = weekdayOf(first);
  const nth = Math.ceil(day / 7);
  return Array.from({ length: repeats }, (_, index): Repeat => {
    const step = index + 1;
    if (frequency === "WEEKLY") return { date: addDays(first, 7 * step) };
    const target = new Date(Date.UTC(year, month - 1 + step, 1));
    const y = target.getUTCFullYear();
    const m = target.getUTCMonth() + 1;
    const offset = (weekday - target.getUTCDay() + 7) % 7;
    const dayOfMonth = 1 + offset + 7 * (nth - 1);
    const key = `${y}-${String(m).padStart(2, "0")}`;
    if (dayOfMonth > daysInMonth(y, m)) return { date: null, month: key, nth, weekday };
    return { date: `${key}-${String(dayOfMonth).padStart(2, "0")}` };
  });
}
