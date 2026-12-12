import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { pageAuth } from "@/modules/auth/server";
import { logoutAction } from "../../(auth)/actions";

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const auth = await pageAuth();
  if (!auth.isPlatformAdmin) redirect("/");
  return (
    <div className="p-6">
      <header className="mb-6 flex items-center justify-between">
        <strong>Plataforma</strong>
        <form action={logoutAction}><Button type="submit" variant="outline" size="sm">Sair</Button></form>
      </header>
      {children}
    </div>
  );
}
