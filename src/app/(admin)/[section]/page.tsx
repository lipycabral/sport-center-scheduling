import { notFound, redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { MENU } from "@/shared/constants/menu";

export default async function PlaceholderPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const item = MENU.find((m) => m.href === `/${section}`);
  if (!item) notFound();
  const auth = await pageAuth();
  if (!auth.permissions.has(item.permission)) redirect("/");
  return <h1 className="text-2xl font-semibold">{item.label}</h1>;
}
