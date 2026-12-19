import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";

export default async function NewBookingPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("bookings.create")) redirect("/bookings");
  const q = await searchParams;
  redirect(`/calendar?${new URLSearchParams({ view: "week", ...q })}`);
}
