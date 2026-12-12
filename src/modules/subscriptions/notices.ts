import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/infrastructure/email";
import { env } from "@/lib/env";
import { recordAudit } from "@/modules/audit";
import { accessState, type AccessPhase } from "./access";

const ENDING_SOON_DAYS = 3;
type Kind = "ENDING_SOON" | "GRACE_STARTED" | "READ_ONLY_STARTED";

const COPY: Record<Kind, (name: string, date: string) => { subject: string; text: string }> = {
  ENDING_SOON: (name, date) => ({
    subject: "Seu período de uso termina em breve",
    text: `O acesso de ${name} vence em ${date}. Fale com a gente para liberar o plano e não perder o acesso.`,
  }),
  GRACE_STARTED: (name) => ({
    subject: "Seu período de uso terminou",
    text: `O acesso de ${name} venceu. Você tem 5 dias de carência antes do painel ficar somente leitura e a página pública sair do ar.`,
  }),
  READ_ONLY_STARTED: (name) => ({
    subject: "Painel em modo leitura",
    text: `A carência de ${name} terminou. Seus dados estão preservados, mas novas reservas e edições estão suspensas até a liberação do plano.`,
  }),
};

function kindFor(phase: AccessPhase, expiresAt: Date | null, now: Date): Kind | null {
  if (phase === "GRACE") return "GRACE_STARTED";
  if (phase === "READ_ONLY") return "READ_ONLY_STARTED";
  if (expiresAt && expiresAt.getTime() - now.getTime() <= ENDING_SOON_DAYS * 86_400_000) return "ENDING_SOON";
  return null;
}

export async function sendSubscriptionNotices(now = new Date()) {
  const subs = await prisma.tenantSubscription.findMany({
    where: { status: { in: ["TRIALING", "ACTIVE"] }, tenant: { status: "ACTIVE" } },
    include: { tenant: { include: { users: { where: { status: "ACTIVE", role: { systemKey: "SUPER_ADMIN" } } } } } },
  });
  let sent = 0;
  for (const sub of subs) {
    const state = accessState(sub, now);
    const kind = kindFor(state.phase, state.expiresAt, now);
    if (!kind || !state.expiresAt) continue;

    const key = `${kind}:${state.expiresAt.toISOString()}`;
    const done = await prisma.auditLog.findFirst({
      where: { tenantId: sub.tenantId, action: "subscription.notice", entityId: key },
      select: { id: true },
    });
    if (done) continue;

    const date = state.expiresAt.toLocaleDateString("pt-BR", { timeZone: sub.tenant.timezone });
    const { subject, text } = COPY[kind](sub.tenant.name, date);
    for (const user of sub.tenant.users) {
      await sendEmail({ to: user.email, subject, text: `${text}\n\n${env().APP_URL}` });
      sent++;
    }
    await recordAudit({ tenantId: sub.tenantId, userId: null, action: "subscription.notice", entityType: "subscription", entityId: key });
  }
  return { sent };
}
