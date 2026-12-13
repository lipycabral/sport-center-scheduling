export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-primary p-12 text-primary-foreground lg:flex">
        <div className="flex items-center gap-3 text-lg font-bold">
          <span className="brand-mark bg-white text-primary" aria-hidden>S</span>
          Sport Center
        </div>
        <div>
          <p className="text-6xl font-extrabold leading-[1.02] tracking-tight">Sua quadra cheia, sem planilha.</p>
          <p className="mt-6 max-w-md text-lg text-primary-foreground/80">Agenda online, clientes e relatórios do seu estabelecimento em um só lugar.</p>
        </div>
        <p className="text-sm text-primary-foreground/70">Reservas confirmadas na hora, sem conflito de horário.</p>
        <div className="pointer-events-none absolute -right-24 -top-24 size-96 rounded-full bg-white/10" aria-hidden />
        <div className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-white/10" aria-hidden />
      </aside>
      <main className="flex items-center justify-center bg-white p-6 sm:p-10">
        <div className="flex w-full max-w-sm flex-col gap-6">{children}</div>
      </main>
    </div>
  );
}
