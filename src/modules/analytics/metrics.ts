import { localMinuteToUtc, utcToLocalInput, weekdayOf } from "@/shared/utils/time";
import type { Dataset, DatasetBooking, Status } from "./dataset";

const MINUTE = 60_000;
export const money = (n: number) => Math.round(n * 100) / 100;
const pct = (num: number, den: number) => (den === 0 ? 0 : Math.round((num / den) * 1000) / 10);

export const occupies = (b: Pick<DatasetBooking, "status">) => b.status !== "CANCELLED";
const minutesOf = (b: Pick<DatasetBooking, "startAt" | "endAt">) => (b.endAt.getTime() - b.startAt.getTime()) / MINUTE;

export function availableMinutes(d: Dataset, courtId: string) {
  const court = d.courts.find((c) => c.id === courtId);
  if (!court) return 0;
  const blocks = d.blocks.filter((b) => b.courtId === courtId);
  let total = 0;
  for (const date of d.period.days) {
    const sched = court.schedules.find((s) => s.dayOfWeek === weekdayOf(date));
    if (!sched?.isAvailable) continue;
    const open = localMinuteToUtc(date, sched.openingMinute, d.tz).getTime();
    const close = localMinuteToUtc(date, sched.closingMinute, d.tz).getTime();
    let minutes = (close - open) / MINUTE;
    for (const b of blocks) {
      const overlap = Math.min(close, b.endAt.getTime()) - Math.max(open, b.startAt.getTime());
      if (overlap > 0) minutes -= overlap / MINUTE;
    }
    total += Math.max(0, minutes);
  }
  return total;
}

export function courtPerformance(d: Dataset) {
  return d.courts.map((court) => {
    const own = d.bookings.filter((b) => b.courtId === court.id);
    const live = own.filter(occupies);
    const bookedMinutes = live.reduce((s, b) => s + minutesOf(b), 0);
    const available = availableMinutes(d, court.id);
    return {
      courtId: court.id,
      court: court.name,
      bookings: live.length,
      cancelled: own.length - live.length,
      bookedMinutes,
      availableMinutes: available,
      occupancy: available === 0 ? 0 : Math.min(100, pct(bookedMinutes, available)),
      realized: money(own.filter((b) => b.status === "COMPLETED").reduce((s, b) => s + b.totalAmount, 0)),
      forecast: money(own.filter((b) => b.status === "CONFIRMED" && b.startAt > d.now).reduce((s, b) => s + b.totalAmount, 0)),
    };
  });
}

export function bookingsPerDay(d: Dataset) {
  const counts = new Map(d.period.days.map((day) => [day, 0]));
  for (const b of d.bookings.filter(occupies)) {
    const day = utcToLocalInput(b.startAt, d.tz).slice(0, 10);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return [...counts].map(([date, count]) => ({ date, count }));
}

export function bookingsPerHour(d: Dataset) {
  const counts = new Map<number, number>();
  for (const b of d.bookings.filter(occupies)) {
    const hour = Number(utcToLocalInput(b.startAt, d.tz).slice(11, 13));
    counts.set(hour, (counts.get(hour) ?? 0) + 1);
  }
  return [...counts].map(([hour, count]) => ({ hour, count })).sort((a, b) => a.hour - b.hour);
}

export function statusDistribution(d: Dataset) {
  const statuses: Status[] = ["CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELLED"];
  return statuses.map((status) => ({ status, count: d.bookings.filter((b) => b.status === status).length }));
}

export function recurringCustomers(d: Dataset) {
  const byCustomer = new Map<string, { name: string; phone: string; bookings: number; amount: number }>();
  for (const b of d.bookings.filter(occupies)) {
    const row = byCustomer.get(b.customerId) ?? { name: b.customerName, phone: b.customerPhone, bookings: 0, amount: 0 };
    row.bookings++;
    row.amount += b.totalAmount;
    byCustomer.set(b.customerId, row);
  }
  return [...byCustomer.values()].filter((c) => c.bookings >= 2).sort((a, b) => b.bookings - a.bookings || a.name.localeCompare(b.name));
}

export function overview(d: Dataset, includeRevenue: boolean) {
  const live = d.bookings.filter(occupies);
  const cancelled = d.bookings.length - live.length;
  const performance = courtPerformance(d);
  const booked = performance.reduce((s, c) => s + c.bookedMinutes, 0);
  const available = performance.reduce((s, c) => s + c.availableMinutes, 0);
  const compare = (current: number, previous: number) => ({ current, previous, change: previous === 0 ? null : pct(current - previous, previous) });

  return {
    period: { range: d.period.range, from: d.period.from, to: d.period.to },
    kpis: {
      today: compare(d.counts.today, d.counts.yesterday),
      bookings: compare(live.length, d.counts.previous),
      futureConfirmed: d.counts.future,
      occupancy: { percent: available === 0 ? 0 : Math.min(100, pct(booked, available)), bookedHours: money(booked / 60), availableHours: money(available / 60) },
      cancellations: { count: cancelled, percent: pct(cancelled, d.bookings.length) },
      customers: { total: d.counts.customersTotal, new: d.counts.customersNew, recurring: recurringCustomers(d).length },
      ...(includeRevenue
        ? {
            revenue: {
              realized: money(d.bookings.filter((b) => b.status === "COMPLETED").reduce((s, b) => s + b.totalAmount, 0)),
              forecast: money(d.bookings.filter((b) => b.status === "CONFIRMED" && b.startAt > d.now).reduce((s, b) => s + b.totalAmount, 0)),
            },
          }
        : {}),
    },
    charts: {
      bookingsPerDay: bookingsPerDay(d),
      bookingsPerHour: bookingsPerHour(d),
      statusDistribution: statusDistribution(d),
      courts: performance.map((c) => (includeRevenue ? c : { ...c, realized: undefined, forecast: undefined })),
    },
  };
}
