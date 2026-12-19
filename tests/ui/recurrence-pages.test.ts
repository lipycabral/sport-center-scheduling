import { createElement, type FunctionComponent } from "react";
import { describe, expect, it } from "vitest";
import AdminSeriesPage from "@/app/(admin)/bookings/series/[groupId]/page";
import { createBookingAction } from "@/app/(admin)/bookings/actions";
import { createPublicBookingAction } from "@/app/(public)/book/actions";
import BookPage from "@/app/(public)/book/page";
import { DayPicker } from "@/app/(public)/book/day-picker";
import { RecurrencePicker } from "@/app/(public)/book/recurrence-picker";
import PublicSeriesPage from "@/app/(public)/book/series/[groupId]/page";
import { createRecurringBookings } from "@/modules/bookings/service";
import { RecurrenceFields } from "@/components/recurrence-fields";
import { encodeSkipped } from "@/shared/utils/recurrence-labels";
import { freshIp } from "../support/session";
import { actAs, onHost, state } from "../support/next-state";
import { form, redirectOf, render } from "../support/ui";
import { DAY, at, phone, scenario, search } from "./scenario";

const group = (id: string) => Promise.resolve({ groupId: id });

describe("recurring series pages", () => {
  it("lists the series for staff, with the skipped dates, and hides unknown or foreign series", async () => {
    const x = await scenario();
    actAs(x.owner.cookie);
    const series = await createRecurringBookings(x.owner.write("bookings.create"), {
      courtId: x.court.id,
      startAt: at(`${DAY}T15:00`).toISOString(),
      durationMinutes: 60,
      customer: { name: "Rita Fixa", phone: phone() },
      recurrence: { frequency: "WEEKLY", repeats: 2 },
    });

    const created = await render(AdminSeriesPage({ params: group(series.recurrenceGroupId), searchParams: search({ ok: "created" }) }));
    expect(created).toContain("Rita Fixa");
    expect(created).toContain("3 reservas criadas.");
    expect(created).not.toContain("não foi reservada");

    const skipped = await render(AdminSeriesPage({ params: group(series.recurrenceGroupId), searchParams: search({ skipped: encodeSkipped([{ date: "2031-08-04", month: "2031-08", reason: "CONFLICT" }]) }) }));
    expect(skipped).toContain("1 data não foi reservada");
    const several = await render(AdminSeriesPage({ params: group(series.recurrenceGroupId), searchParams: search({ skipped: encodeSkipped([{ date: null, month: "2031-09", reason: "NO_SUCH_DATE" }, { date: "2031-10-06", month: "2031-10", reason: "BLOCKED" }]) }) }));
    expect(several).toContain("2 datas não foram reservadas");

    await expect(AdminSeriesPage({ params: group("00000000-0000-4000-8000-000000000000"), searchParams: search() })).rejects.toThrow("NOT_FOUND");
  });

  it("keeps the public series page for the customer link and refuses unknown groups", async () => {
    const x = await scenario();
    onHost(x.host);
    state.headers.set("x-forwarded-for", freshIp());
    actAs(null);

    const picker = await render(BookPage({ searchParams: search({ courtId: x.court.id, date: DAY, recurrence: "MONTHLY", repeats: "2" }) }));
    expect(picker).toContain("Recorrência");
    expect(picker).toContain("Mensal");

    const body = { courtId: x.court.id, date: DAY, startAt: at(`${DAY}T16:00`).toISOString(), name: "Leo Fixo", phone: phone(), email: "", consent: "on", recurrence: "WEEKLY", repeats: "2" };
    const url = await redirectOf(createPublicBookingAction(form(body)));
    expect(url).toMatch(/^\/book\/series\/[0-9a-f-]{36}\?ok=created/);
    const groupId = url.split("?")[0].split("/")[3];

    const page = await render(PublicSeriesPage({ params: group(groupId), searchParams: search({ ok: "created" }) }));
    expect(page).toContain("Leo Fixo");
    expect(page).toContain("3 reservas confirmadas");
    const withSkips = await render(PublicSeriesPage({ params: group(groupId), searchParams: search({ skipped: encodeSkipped([{ date: "2031-08-04", month: "2031-08", reason: "CONFLICT" }, { date: null, month: "2031-09", reason: "NO_SUCH_DATE" }]) }) }));
    expect(withSkips).toContain("2 datas não foram reservadas");

    await expect(PublicSeriesPage({ params: group("not-a-uuid"), searchParams: search() })).rejects.toThrow("NOT_FOUND");
    await expect(PublicSeriesPage({ params: group("00000000-0000-4000-8000-000000000000"), searchParams: search() })).rejects.toThrow("NOT_FOUND");
  });
});

describe("panel booking action", () => {
  it("books for an existing customer and creates a recurring series with the skipped dates", async () => {
    const x = await scenario();
    actAs(x.owner.cookie);
    const single = await redirectOf(createBookingAction(form({ courtId: x.court.id, date: DAY, time: "18:00", durationMinutes: "60", customerId: x.customer.id })));
    expect(single).toMatch(/^\/bookings\/[0-9a-f-]{36}\?ok=created$/);

    const weekly = { courtId: x.court.id, date: DAY, time: "19:00", durationMinutes: "60", customerName: "Dora Semanal", customerPhone: phone(), recurrence: "WEEKLY", repeats: "2" };
    expect(await redirectOf(createBookingAction(form(weekly)))).toMatch(/^\/bookings\/series\/[0-9a-f-]{36}\?ok=created$/);
    const clash = await redirectOf(createBookingAction(form({ ...weekly, customerPhone: phone() })));
    expect(clash).toBe("/calendar?view=week&error=CONFLICT");

    const monthly = { courtId: x.court.id, date: DAY, time: "20:00", durationMinutes: "60", customerName: "Mia Mensal", customerPhone: phone(), recurrence: "MONTHLY", repeats: "1" };
    expect(await redirectOf(createBookingAction(form(monthly)))).toMatch(/^\/bookings\/series\//);
  });
});

describe("recurrence controls", () => {
  it("renders the public pickers with and without a chosen recurrence", async () => {
    const off = await render(createElement(RecurrencePicker, { date: DAY, value: null, max: 4 }));
    expect(off).toContain("Não repete");
    expect(off).not.toContain("Quantas vezes");
    const on = await render(createElement(RecurrencePicker, { date: DAY, value: { frequency: "WEEKLY", repeats: 3 }, max: 4 }));
    expect(on).toContain("Quantas vezes");
    expect(on).toContain("por mais 3 semanas");

    const first = await render(createElement(DayPicker as unknown as FunctionComponent<Record<string, unknown>>, { courtId: "c", date: DAY, today: DAY, prev: null, next: "2031-07-15" }, "slots"));
    expect(first).not.toContain("Dia anterior");
    const later = await render(createElement(DayPicker as unknown as FunctionComponent<Record<string, unknown>>, { courtId: "c", date: DAY, today: "2031-07-01", prev: "2031-07-13", next: "2031-07-15", extra: "&recurrence=WEEKLY&repeats=2" }, "slots"));
    expect(later).toContain("Dia anterior");
  });

  it("renders the panel recurrence fields collapsed by default", async () => {
    expect(await render(createElement(RecurrenceFields))).toContain("Não repete");
  });
});
