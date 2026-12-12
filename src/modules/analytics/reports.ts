import { utcToLocalInput, weekdayOf } from "@/shared/utils/time";
import type { Dataset } from "./dataset";
import { bookingsPerHour, courtPerformance, money, occupies, recurringCustomers } from "./metrics";

export const REPORT_TYPES = ["bookings", "by-court", "occupancy", "peak-hours", "busiest-days", "cancellations", "recurring-customers", "forecast-revenue"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export type Report = { type: ReportType; title: string; columns: { key: string; label: string }[]; rows: Record<string, string | number>[] };

const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const STATUS = { CONFIRMED: "Confirmada", COMPLETED: "Concluída", NO_SHOW: "Não compareceu", CANCELLED: "Cancelada" } as const;
const SOURCE = { PUBLIC: "Online", ADMIN: "Painel" } as const;
const brDateTime = (d: Date, tz: string) => {
  const local = utcToLocalInput(d, tz);
  return `${local.slice(8, 10)}/${local.slice(5, 7)}/${local.slice(0, 4)} ${local.slice(11, 16)}`;
};
const brDate = (iso: string) => iso.split("-").reverse().join("/");
const hours = (minutes: number) => money(minutes / 60);

const FINANCE_ONLY: ReportType[] = ["forecast-revenue"];
export const needsFinance = (type: ReportType) => FINANCE_ONLY.includes(type);

export function buildReport(d: Dataset, type: ReportType, includeRevenue: boolean): Report {
  const courtName = (id: string) => d.courts.find((c) => c.id === id)?.name ?? "";
  const cols = (...c: [string, string][]) => c.map(([key, label]) => ({ key, label }));
  const money$ = <T extends [string, string]>(...c: T[]) => (includeRevenue ? c : []);

  if (type === "bookings") {
    return {
      type,
      title: "Reservas por período",
      columns: cols(["start", "Início"], ["court", "Quadra"], ["customer", "Cliente"], ["phone", "Telefone"], ["status", "Status"], ["source", "Origem"], ...money$<[string, string]>(["amount", "Valor (R$)"])),
      rows: d.bookings.map((b) => ({ start: brDateTime(b.startAt, d.tz), court: courtName(b.courtId), customer: b.customerName, phone: b.customerPhone, status: STATUS[b.status], source: SOURCE[b.source], ...(includeRevenue ? { amount: b.totalAmount } : {}) })),
    };
  }

  if (type === "by-court") {
    const rows = courtPerformance(d).map((c) => ({ court: c.court, bookings: c.bookings, cancelled: c.cancelled, ...(includeRevenue ? { realized: c.realized, forecast: c.forecast } : {}) }));
    return { type, title: "Reservas por quadra", columns: cols(["court", "Quadra"], ["bookings", "Reservas"], ["cancelled", "Canceladas"], ...money$<[string, string]>(["realized", "Realizado (R$)"], ["forecast", "Previsto (R$)"])), rows };
  }

  if (type === "occupancy") {
    const rows = courtPerformance(d).map((c) => ({ court: c.court, bookedHours: hours(c.bookedMinutes), availableHours: hours(c.availableMinutes), occupancy: c.occupancy }));
    return { type, title: "Ocupação por quadra", columns: cols(["court", "Quadra"], ["bookedHours", "Horas reservadas"], ["availableHours", "Horas disponíveis"], ["occupancy", "Ocupação (%)"]), rows };
  }

  if (type === "peak-hours") {
    return { type, title: "Horários mais procurados", columns: cols(["hour", "Horário"], ["count", "Reservas"]), rows: bookingsPerHour(d).sort((a, b) => b.count - a.count || a.hour - b.hour).map((h) => ({ hour: `${String(h.hour).padStart(2, "0")}:00`, count: h.count })) };
  }

  if (type === "busiest-days") {
    const perDate = new Map<string, number>();
    for (const b of d.bookings.filter(occupies)) {
      const day = utcToLocalInput(b.startAt, d.tz).slice(0, 10);
      perDate.set(day, (perDate.get(day) ?? 0) + 1);
    }
    const rows = [...perDate].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([date, count]) => ({ date: brDate(date), weekday: WEEKDAYS[weekdayOf(date)], count }));
    return { type, title: "Dias com maior movimento", columns: cols(["date", "Data"], ["weekday", "Dia da semana"], ["count", "Reservas"]), rows };
  }

  if (type === "cancellations") {
    return {
      type,
      title: "Cancelamentos",
      columns: cols(["start", "Início"], ["court", "Quadra"], ["customer", "Cliente"], ["late", "Tardio"], ["reason", "Motivo"]),
      rows: d.bookings.filter((b) => b.status === "CANCELLED").map((b) => ({ start: brDateTime(b.startAt, d.tz), court: courtName(b.courtId), customer: b.customerName, late: b.cancelledLate ? "Sim" : "Não", reason: b.cancellationReason ?? "" })),
    };
  }

  if (type === "recurring-customers") {
    return {
      type,
      title: "Clientes recorrentes",
      columns: cols(["customer", "Cliente"], ["phone", "Telefone"], ["bookings", "Reservas"], ...money$<[string, string]>(["amount", "Valor (R$)"])),
      rows: recurringCustomers(d).map((c) => ({ customer: c.name, phone: c.phone, bookings: c.bookings, ...(includeRevenue ? { amount: money(c.amount) } : {}) })),
    };
  }

  const perDay = new Map<string, { count: number; amount: number }>();
  for (const b of d.bookings.filter((x) => x.status === "CONFIRMED" && x.startAt > d.now)) {
    const day = utcToLocalInput(b.startAt, d.tz).slice(0, 10);
    const row = perDay.get(day) ?? { count: 0, amount: 0 };
    row.count++;
    row.amount += b.totalAmount;
    perDay.set(day, row);
  }
  return {
    type: "forecast-revenue",
    title: "Receita prevista por período",
    columns: cols(["date", "Data"], ["count", "Reservas confirmadas"], ["amount", "Previsto (R$)"]),
    rows: [...perDay].sort((a, b) => a[0].localeCompare(b[0])).map(([date, v]) => ({ date: brDate(date), count: v.count, amount: money(v.amount) })),
  };
}

export function toCsv(report: Report): string {
  const cell = (v: string | number) => {
    let s = typeof v === "number" ? String(v).replace(".", ",") : v;
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [report.columns.map((c) => cell(c.label)).join(";"), ...report.rows.map((r) => report.columns.map((c) => cell(r[c.key] ?? "")).join(";"))];
  return `﻿${lines.join("\r\n")}\r\n`;
}
