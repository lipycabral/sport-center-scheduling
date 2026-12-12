import { env } from "@/lib/env";
import { log } from "@/shared/log";

export type Email = { to: string; subject: string; text: string };

export const outbox: Email[] = [];

export async function sendEmail(email: Email): Promise<void> {
  const transport = env().EMAIL_TRANSPORT;
  if (transport === "memory") {
    outbox.push(email);
    return;
  }
  if (transport === "log") {
    log.info("email", { ...email });
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env().RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env().EMAIL_FROM, to: email.to, subject: email.subject, text: email.text }),
  });
  if (!res.ok) {
    log.error("email provider failed", { status: res.status, to: email.to });
    throw new Error(`email provider responded ${res.status}`);
  }
}
