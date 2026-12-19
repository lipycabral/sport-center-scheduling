import { describe, expect, it } from "vitest";
import BookingPage from "@/app/(admin)/bookings/[id]/page";
import NewBookingPage from "@/app/(admin)/bookings/new/page";
import BookingsPage from "@/app/(admin)/bookings/page";
import CalendarPage from "@/app/(admin)/calendar/page";
import CourtPage from "@/app/(admin)/courts/[id]/page";
import NewCourtPage from "@/app/(admin)/courts/new/page";
import CourtsPage from "@/app/(admin)/courts/page";
import CustomerPage from "@/app/(admin)/customers/[id]/page";
import CustomersPage from "@/app/(admin)/customers/page";
import DashboardPage from "@/app/(admin)/dashboard/page";
import EmployeesPage from "@/app/(admin)/employees/page";
import AdminLayout from "@/app/(admin)/layout";
import ReportsPage from "@/app/(admin)/reports/page";
import SettingsPage from "@/app/(admin)/settings/page";
import Home from "@/app/page";
import { staffSession } from "../support/session";
import { actAs } from "../support/next-state";
import { redirectOf, render } from "../support/ui";
import { DAY, idParams, scenario, search } from "./scenario";

describe("admin pages", () => {
  it("renders every page for the owner with real data", async () => {
    const x = await scenario();
    actAs(x.owner.cookie);

    expect(await render(DashboardPage({ searchParams: search() }))).toContain("Dashboard");
    expect(await render(DashboardPage({ searchParams: search({ range: "custom", from: DAY, to: DAY, courtId: x.court.id }) }))).toContain("Quadra Alfa");
    expect(await render(DashboardPage({ searchParams: search({ range: "bad" }) }))).toBeTruthy();

    const calendar = (q: Record<string, string>) => render(CalendarPage({ searchParams: search(q) }));
    expect(await calendar({ date: DAY })).toContain("Ana Souza");
    expect(await calendar({ date: DAY, view: "week", courtId: x.court.id })).toContain("Quadra Alfa");
    expect(await calendar({ date: DAY, view: "month" })).toContain("2031");
    expect(await calendar({ date: DAY, view: "day", status: "CANCELLED" })).toBeTruthy();
    expect(await calendar({ view: "week" })).toBeTruthy();

    expect(await render(BookingsPage({ searchParams: search() }))).toContain("Ana Souza");
    expect(await render(BookingsPage({ searchParams: search({ q: "ana", status: "CONFIRMED", courtId: x.court.id, from: DAY, to: DAY, page: "1" }) }))).toContain("Ana Souza");
    expect(await render(BookingPage({ params: idParams(x.booking.id), searchParams: search() }))).toContain("Ana Souza");
    expect(await render(BookingPage({ params: idParams(x.booking.id), searchParams: search({ ok: "updated", error: "CONFLICT" }) }))).toBeTruthy();
    expect(await render(BookingPage({ params: idParams(x.past.id), searchParams: search() }))).toBeTruthy();
    await expect(NewBookingPage({ searchParams: search({ courtId: x.court.id, date: DAY, time: "14:00" }) })).rejects.toThrow(/^REDIRECT:\/calendar\?view=week/);
    const week = await calendar({ date: DAY, view: "week", courtId: x.court.id, time: "14:00", error: "CONFLICT" });
    expect(week).toContain("data-booking-dialog");
    expect(week).toContain("data-new-booking");

    expect(await render(CourtsPage({ searchParams: search() }))).toContain("Quadra Alfa");
    expect(await render(CourtsPage({ searchParams: search({ ok: "deleted" }) }))).toBeTruthy();
    expect(await render(NewCourtPage({ searchParams: search({ error: "VALIDATION_ERROR" }) }))).toBeTruthy();
    expect(await render(CourtPage({ params: idParams(x.court.id), searchParams: search({ ok: "created" }) }))).toContain("Quadra Alfa");
    expect(await render(CourtPage({ params: idParams(x.second.id), searchParams: search({ error: "CONFLICT" }) }))).toContain("Manutenção");
    expect(await render(CourtPage({ params: idParams(x.court.id), searchParams: search({ conflict: "1", start: `${DAY}T08:00`, end: `${DAY}T12:00`, reason: "MAINTENANCE", note: "n" }) }))).toContain("Ana Souza");

    expect(await render(CustomersPage({ searchParams: search() }))).toContain("Ana Souza");
    expect(await render(CustomersPage({ searchParams: search({ q: "ana", page: "1", error: "CONFLICT" }) }))).toContain("Ana Souza");
    expect(await render(CustomerPage({ params: idParams(x.customer.id), searchParams: search({ ok: "updated" }) }))).toBeTruthy();
    expect(await render(EmployeesPage({ searchParams: search({ ok: "invited" }) }))).toBeTruthy();
    expect(await render(EmployeesPage({ searchParams: search({ error: "CONFLICT" }) }))).toBeTruthy();
    expect(await render(ReportsPage({ searchParams: search() }))).toBeTruthy();
    for (const type of ["bookings", "by-court", "occupancy", "peak-hours", "busiest-days", "cancellations", "recurring-customers", "forecast-revenue"]) {
      expect(await render(ReportsPage({ searchParams: search({ type, range: "30d" }) }))).toBeTruthy();
    }
    expect(await render(SettingsPage({ searchParams: search() }))).toContain(x.host);
    expect(await render(SettingsPage({ searchParams: search({ ok: "saved", error: "CONFLICT" }) }))).toBeTruthy();
    expect(await render(AdminLayout({ children: null }))).toContain("Dashboard");
  });

  it("answers 404 for missing records and redirects visitors and people without permission", async () => {
    const x = await scenario();
    actAs(x.owner.cookie);
    const missing = "5f1e7c1a-6a3c-4d4e-9a0b-0f4c8a7d9b11";
    const pages = [BookingPage, CourtPage, CustomerPage];
    for (const Page of pages) {
      await expect(Page({ params: idParams(missing), searchParams: search() })).rejects.toThrow("NOT_FOUND");
    }
    expect(await redirectOf(Home())).toBe("/dashboard");

    const attendant = await staffSession("ATTENDANT", x.owner.provisioned);
    actAs(attendant.cookie);
    expect(await redirectOf(SettingsPage({ searchParams: search() }))).toBe("/");
    expect(await redirectOf(EmployeesPage({ searchParams: search() }))).toBe("/");
    expect(await redirectOf(DashboardPage({ searchParams: search() }))).toBe("/");
    expect(await redirectOf(ReportsPage({ searchParams: search() }))).toBe("/");

    actAs(null);
    for (const run of [() => Home(), () => CalendarPage({ searchParams: search() }), () => BookingsPage({ searchParams: search() }), () => CourtsPage({ searchParams: search() })]) {
      expect(await redirectOf(run())).toBe("/login");
    }
  });
});

describe("admin pages for limited roles and empty tenants", () => {
  const pages = (x: Awaited<ReturnType<typeof scenario>>) => [
    () => DashboardPage({ searchParams: search() }),
    () => CalendarPage({ searchParams: search({ date: DAY }) }),
    () => CalendarPage({ searchParams: search({ date: DAY, view: "week", courtId: x.court.id }) }),
    () => CalendarPage({ searchParams: search({ date: DAY, view: "month", courtId: x.court.id }) }),
    () => BookingsPage({ searchParams: search() }),
    () => BookingsPage({ searchParams: search({ q: "zzz-nobody", page: "9" }) }),
    () => BookingPage({ params: idParams(x.booking.id), searchParams: search() }),
    () => BookingPage({ params: idParams(x.past.id), searchParams: search({ error: "FORBIDDEN" }) }),
    () => CourtsPage({ searchParams: search() }),
    () => NewCourtPage({ searchParams: search() }),
    () => CourtPage({ params: idParams(x.court.id), searchParams: search() }),
    () => CourtPage({ params: idParams(x.second.id), searchParams: search({ conflict: "1", start: `${DAY}T09:00`, end: `${DAY}T10:00`, reason: "UNAVAILABLE" }) }),
    () => CustomersPage({ searchParams: search() }),
    () => CustomersPage({ searchParams: search({ q: "zzz-nobody" }) }),
    () => CustomerPage({ params: idParams(x.customer.id), searchParams: search() }),
    () => CustomerPage({ params: idParams(x.booking.customerId), searchParams: search({ error: "CONFLICT" }) }),
    () => EmployeesPage({ searchParams: search() }),
    () => ReportsPage({ searchParams: search({ type: "forecast-revenue" }) }),
    () => ReportsPage({ searchParams: search({ type: "cancellations", range: "custom", from: "2031-01-02", to: "2031-01-01" }) }),
    () => SettingsPage({ searchParams: search() }),
  ];

  it("renders or redirects consistently for a manager and an attendant", async () => {
    const x = await scenario();
    for (const role of ["MANAGER", "ATTENDANT"] as const) {
      const person = await staffSession(role, x.owner.provisioned);
      actAs(person.cookie);
      for (const page of pages(x)) {
        try {
          expect(await render(page())).toBeTruthy();
        } catch (err) {
          expect((err as Error).message).toMatch(/^REDIRECT:\//);
        }
      }
    }
  });

  it("renders the empty states of a brand new establishment", async () => {
    const x = await scenario();
    const fresh = await staffSession("SUPER_ADMIN");
    actAs(fresh.cookie);
    for (const page of pages(x)) {
      try {
        expect(await render(page())).toBeTruthy();
      } catch (err) {
        expect((err as Error).message).toMatch(/^(REDIRECT:\/|NOT_FOUND)/);
      }
    }
    expect(await render(CourtsPage({ searchParams: search() }))).toContain("Nenhuma");
    expect(await render(BookingsPage({ searchParams: search() }))).toBeTruthy();
  });
});
