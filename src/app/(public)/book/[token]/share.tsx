import { headers } from "next/headers";

type Booking = { token: string; court: string; startAt: Date; endAt: Date; totalAmount: unknown; tenant: { name: string } };

export async function shareLink(booking: Booking, fmt: (d: Date) => string) {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
  const text = [
    `Reserva em ${booking.tenant.name}`,
    booking.court,
    `${fmt(booking.startAt)} às ${fmt(booking.endAt).split(", ").pop()}`,
    `Valor: R$ ${booking.totalAmount}`,
    `Consulte ou cancele: ${proto}://${host}/book/${booking.token}`,
  ].join("\n");
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function WhatsappShare({ href }: { href: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 self-start rounded-xl bg-[#25D366] px-5 text-sm font-semibold text-white hover:opacity-90">
          <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden><path d="M12.04 2a9.93 9.93 0 0 0-8.5 15.1L2 22l5.05-1.5A9.94 9.94 0 1 0 12.04 2Zm5.8 14.1c-.25.7-1.4 1.3-1.95 1.35-.5.05-1.13.07-1.8-.12-.4-.13-.93-.3-1.6-.6-2.8-1.2-4.6-4-4.75-4.2-.13-.18-1.1-1.47-1.1-2.8s.7-1.98.95-2.25c.25-.27.55-.33.73-.33h.52c.17 0 .4-.06.6.45.25.6.83 2.05.9 2.2.07.15.12.33.02.5-.1.2-.15.32-.3.5l-.45.5c-.15.15-.3.3-.13.6.17.3.77 1.27 1.65 2.05 1.13 1 2.08 1.3 2.38 1.45.3.15.47.12.65-.07.17-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.28.1 1.75.83 2.05.98.3.15.5.23.57.35.08.13.08.73-.17 1.43Z" /></svg>
          Compartilhar no WhatsApp
        </a>
  );
}
