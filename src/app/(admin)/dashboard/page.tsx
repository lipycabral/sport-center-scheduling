import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";

export default async function DashboardPage() {
  const auth = await pageAuth();
  if (!auth.permissions.has("dashboard.view")) redirect("/");
  return <h1 className="text-2xl font-semibold">Dashboard</h1>;
}
