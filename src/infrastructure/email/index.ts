import { env } from "@/lib/env";

export type Email = { to: string; subject: string; text: string };

export const outbox: Email[] = [];

export async function sendEmail(email: Email): Promise<void> {
  const transport = env().EMAIL_TRANSPORT;
  if (transport === "memory") {
    outbox.push(email);
    return;
  }
  if (transport === "log") {
    console.log(JSON.stringify({ level: "info", msg: "email", ...email }));
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env().RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env().EMAIL_FROM, to: email.to, subject: email.subject, text: email.text }),
  });
  if (!res.ok) throw new Error(`email provider responded ${res.status}`);
}
