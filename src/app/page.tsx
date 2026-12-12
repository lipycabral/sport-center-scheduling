import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { MENU } from "@/shared/constants/menu";

export default async function Home() {
  const auth = await pageAuth();
  if (auth.isPlatformAdmin) redirect("/platform");
  const first = MENU.find((m) => auth.permissions.has(m.permission));
  redirect(first?.href ?? "/login");
}
