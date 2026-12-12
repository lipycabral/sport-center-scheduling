import { describe, expect, it } from "vitest";
import { GET as overviewRoute } from "@/app/api/v1/dashboard/overview/route";
import { GET as revenueRoute } from "@/app/api/v1/dashboard/revenue/route";
import { GET as reportRoute } from "@/app/api/v1/reports/[type]/route";
import { prisma } from "@/lib/prisma";
import { getOverview, getReport, reportCsv } from "@/modules/analytics/service";
import { createBooking, cancelBooking } from "@/modules/bookings/service";
import { createBlock, createCourt } from "@/modules/courts/service";
import { localToUtc } from "@/shared/utils/time";
import { apiRequest, staffSession } from "../support/session";

const TZ = "America/Manaus";
const at = (local: string) => localToUtc(local, TZ)!;
const NOW = at("2031-06-11T12:00");
const PERIOD = { range: "custom", from: "2031-06-10", to: "2031-06-12" };
const phone = () => `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
const courtInput = (name: string) => ({ name, sportType: "futsal", hourlyPrice: "100", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 120, bufferMinutes: 0, status: "ACTIVE" });

async function setup() {
  const s = await staffSession("SUPER_ADMIN");
  const c1 = await createCourt(s.write("courts.create"), courtInput("Alfa"));
  const c2 = await createCourt(s.write("courts.create"), courtInput("Beta"));
  const repeat = { name: "Rita Recorrente", phone: phone() };
  const book = (courtId: string, local: string, extra: Record<string, unknown> = {}) =>
    createBooking(s.write("bookings.create"), { courtId, startAt: at(local).toISOString(), durationMinutes: 60, customer: { name: "Cliente Avulso", phone: phone() }, ...extra }, NOW);
  const done = await book(c1.id, "2031-06-10T09:00", { customer: repeat });
  await prisma.booking.update({ where: { id: done.id }, data: { status: "COMPLETED" } });
  const noShow = await book(c1.id, "2031-06-10T10:00");
  await prisma.booking.update({ where: { id: noShow.id }, data: { status: "NO_SHOW" } });
  const cancelled = await book(c2.id, "2031-06-11T09:00");
  await cancelBooking(s.write("bookings.cancel"), cancelled.id, { reason: "Cliente desistiu" }, NOW);
  await book(c1.id, "2031-06-12T09:00", { customer: repeat });
  await book(c2.id, "2031-06-12T10:00", { totalAmount: "50" });
  await createBlock(s.write("blocks.manage"), c2.id, { startAt: at("2031-06-12T08:00"), endAt: at("2031-06-12T10:00"), reason: "MAINTENANCE" });
  await prisma.customer.updateMany({ where: { tenantId: s.tenant.id }, data: { createdAt: at("2031-06-10T08:00") } });
  const ctx = (...codes: string[]) => ({ ...s.write("dashboard.view"), permissions: new Set(codes) });
  return { s, c1, c2, finance: s.write("dashboard.view", "finance.view", "reports.view"), plain: ctx("dashboard.view", "reports.view") };
}

describe("overview", () => {
  it("computes the KPIs with the revenue rules", async () => {
    const { finance } = await setup();
    const o = await getOverview(finance, PERIOD, NOW);
    expect(o.kpis.bookings).toEqual({ current: 4, previous: 0, change: null });
    expect(o.kpis.today).toEqual({ current: 0, previous: 2, change: -100 });
    expect(o.kpis.futureConfirmed).toBe(2);
    expect(o.kpis.cancellations).toEqual({ count: 1, percent: 20 });
    expect(o.kpis.customers.recurring).toBe(1);
    expect(o.kpis.customers.new).toBe(4);
    expect(o.kpis.revenue).toEqual({ realized: 100, forecast: 150 });
    expect(o.kpis.occupancy).toMatchObject({ bookedHours: 4, availableHours: 82 });
    expect(o.kpis.occupancy.percent).toBeCloseTo(4.9, 1);
  });

  it("builds the charts", async () => {
    const { finance } = await setup();
    const { charts } = await getOverview(finance, PERIOD, NOW);
    expect(charts.bookingsPerDay).toEqual([{ date: "2031-06-10", count: 2 }, { date: "2031-06-11", count: 0 }, { date: "2031-06-12", count: 2 }]);
    expect(charts.bookingsPerHour).toEqual([{ hour: 9, count: 2 }, { hour: 10, count: 2 }]);
    expect(Object.fromEntries(charts.statusDistribution.map((s) => [s.status, s.count]))).toEqual({ CONFIRMED: 2, COMPLETED: 1, NO_SHOW: 1, CANCELLED: 1 });
    const [alfa, beta] = charts.courts;
    expect(alfa).toMatchObject({ court: "Alfa", bookings: 3, availableMinutes: 2520, realized: 100, forecast: 100 });
    expect(beta).toMatchObject({ court: "Beta", bookings: 1, cancelled: 1, availableMinutes: 2400, forecast: 50 });
  });

  it("filters by court and rejects other tenants' courts", async () => {
    const { finance, c1 } = await setup();
    const other = await setup();
    const o = await getOverview(finance, { ...PERIOD, courtId: c1.id }, NOW);
    expect(o.kpis.bookings.current).toBe(3);
    expect(o.charts.courts).toHaveLength(1);
    await expect(getOverview(finance, { ...PERIOD, courtId: other.c1.id }, NOW)).rejects.toMatchObject({ status: 404 });
  });

  it("hides every money field without finance.view", async () => {
    const { plain } = await setup();
    const o = await getOverview(plain, PERIOD, NOW);
    expect(o.kpis).not.toHaveProperty("revenue");
    expect(JSON.stringify(o)).not.toMatch(/realized|forecast/);
  });

  it("keeps tenants apart", async () => {
    const mine = await setup();
    const empty = await staffSession("SUPER_ADMIN");
    expect((await getOverview(empty.write("dashboard.view"), PERIOD, NOW)).kpis.bookings.current).toBe(0);
    expect((await getOverview(mine.finance, PERIOD, NOW)).kpis.bookings.current).toBe(4);
  });

  it("validates the period", async () => {
    const { finance } = await setup();
    await expect(getOverview(finance, { range: "custom", from: "2031-06-12", to: "2031-06-10" }, NOW)).rejects.toMatchObject({ status: 422 });
    await expect(getOverview(finance, { range: "decade" }, NOW)).rejects.toMatchObject({ status: 422 });
  });
});

describe("reports", () => {
  it("lists the bookings of the period in Portuguese labels", async () => {
    const { finance } = await setup();
    const r = await getReport(finance, "bookings", PERIOD, NOW);
    expect(r.rows).toHaveLength(5);
    expect(r.rows[0]).toMatchObject({ start: "10/06/2031 09:00", court: "Alfa", customer: "Rita Recorrente", status: "Concluída", source: "Painel", amount: 100 });
    expect(r.columns.map((c) => c.label)).toContain("Valor (R$)");
  });

  it("covers every report type", async () => {
    const { finance } = await setup();
    const peak = await getReport(finance, "peak-hours", PERIOD, NOW);
    expect(peak.rows).toEqual([{ hour: "09:00", count: 2 }, { hour: "10:00", count: 2 }]);
    expect((await getReport(finance, "busiest-days", PERIOD, NOW)).rows[0]).toMatchObject({ count: 2, weekday: "Terça" });
    expect((await getReport(finance, "cancellations", PERIOD, NOW)).rows).toEqual([{ start: "11/06/2031 09:00", court: "Beta", customer: "Cliente Avulso", late: "Sim", reason: "Cliente desistiu" }]);
    expect((await getReport(finance, "recurring-customers", PERIOD, NOW)).rows).toMatchObject([{ customer: "Rita Recorrente", bookings: 2, amount: 200 }]);
    expect((await getReport(finance, "occupancy", PERIOD, NOW)).rows[0]).toMatchObject({ court: "Alfa", bookedHours: 3, availableHours: 42 });
    expect((await getReport(finance, "by-court", PERIOD, NOW)).rows[1]).toMatchObject({ court: "Beta", bookings: 1, cancelled: 1, forecast: 50 });
    expect((await getReport(finance, "forecast-revenue", PERIOD, NOW)).rows).toEqual([{ date: "12/06/2031", count: 2, amount: 150 }]);
    await expect(getReport(finance, "nope", PERIOD, NOW)).rejects.toMatchObject({ status: 404 });
  });

  it("drops money columns without finance.view and refuses the revenue report", async () => {
    const { plain } = await setup();
    const bookings = await getReport(plain, "bookings", PERIOD, NOW);
    expect(bookings.columns.map((c) => c.key)).not.toContain("amount");
    expect(bookings.rows[0]).not.toHaveProperty("amount");
    expect((await getReport(plain, "by-court", PERIOD, NOW)).columns.map((c) => c.key)).not.toContain("forecast");
    await expect(getReport(plain, "forecast-revenue", PERIOD, NOW)).rejects.toMatchObject({ status: 403 });
  });

  it("exports CSV with injection protection", async () => {
    const { finance, s, c1 } = await setup();
    await createBooking(s.write("bookings.create"), { courtId: c1.id, startAt: at("2031-06-12T15:00").toISOString(), durationMinutes: 60, customer: { name: "=SOMA(1)", phone: phone() } }, NOW);
    const csv = await reportCsv(finance, "bookings", PERIOD, NOW);
    expect(csv.startsWith("﻿Início;Quadra;Cliente;Telefone;Status;Origem;Valor (R$)")).toBe(true);
    expect(csv).toContain("'=SOMA(1)");
    expect(csv).toContain("Rita Recorrente");
  });
});

describe("REST", () => {
  it("serves overview, revenue and CSV with permissions, including in read-only mode", async () => {
    const { s } = await setup();
    const url = "?range=custom&from=2031-06-10&to=2031-06-12";
    const json = await (await overviewRoute(apiRequest(`/api/v1/dashboard/overview${url}`, "GET", s.cookie), undefined)).json();
    expect(json.data.kpis.revenue).toBeDefined();
    expect((await revenueRoute(apiRequest(`/api/v1/dashboard/revenue${url}`, "GET", s.cookie), undefined)).status).toBe(200);

    const attendant = await staffSession("ATTENDANT", s.provisioned);
    expect((await overviewRoute(apiRequest("/api/v1/dashboard/overview", "GET", attendant.cookie), undefined)).status).toBe(403);
    expect((await overviewRoute(apiRequest("/api/v1/dashboard/overview", "GET", ""), undefined)).status).toBe(401);

    await prisma.tenantSubscription.update({ where: { tenantId: s.tenant.id }, data: { status: "SUSPENDED" } });
    const fresh = await staffSession("SUPER_ADMIN", s.provisioned);
    const res = await reportRoute(apiRequest(`/api/v1/reports/bookings${url}&format=csv`, "GET", fresh.cookie), { params: Promise.resolve({ type: "bookings" }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toContain("bookings.csv");
    expect(await res.text()).toContain("Rita Recorrente");
    expect((await reportRoute(apiRequest("/api/v1/reports/nope", "GET", fresh.cookie), { params: Promise.resolve({ type: "nope" }) })).status).toBe(404);
  });
});
