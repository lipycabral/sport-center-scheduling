import Link from "next/link";
import { Button } from "@/components/ui/button";
import { pageAuth } from "@/modules/auth/server";
import { MENU } from "@/shared/constants/menu";
import { logoutAction } from "../(auth)/actions";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const auth = await pageAuth();
  const items = MENU.filter((m) => auth.permissions.has(m.permission));
  return (
    <div className="flex min-h-screen">
      <aside className="flex w-56 flex-col gap-1 border-r p-4">
        <p className="mb-4 text-sm font-medium">{auth.name}</p>
        <nav className="flex flex-1 flex-col gap-1">
          {items.map((i) => (
            <Link key={i.href} href={i.href} className="rounded px-2 py-1 text-sm hover:bg-zinc-100">
              {i.label}
            </Link>
          ))}
        </nav>
        <form action={logoutAction}>
          <Button type="submit" variant="outline" size="sm">Sair</Button>
        </form>
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
