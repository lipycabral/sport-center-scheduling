import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { logoutAction } from "../../(auth)/actions";
import { SubmitButton } from "@/components/submit-button";

export default async function PlatformLayout({ children }: { children: React.ReactNode }) {
  const auth = await pageAuth();
  if (!auth.isPlatformAdmin) redirect("/");
  return (
    <div className="p-6">
      <header className="mb-6 flex items-center justify-between">
        <strong>Plataforma</strong>
        <form action={logoutAction}><SubmitButton variant="outline" size="sm">Sair</SubmitButton></form>
      </header>
      {children}
    </div>
  );
}
