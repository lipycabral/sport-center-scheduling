import { sendEmail } from "@/infrastructure/email";
import { env } from "@/lib/env";

const link = (path: string, token: string) => `${env().APP_URL}${path}?token=${encodeURIComponent(token)}`;

export const sendVerificationEmail = (to: string, name: string, token: string) =>
  sendEmail({
    to,
    subject: "Confirme seu e-mail",
    text: `Olá, ${name}.\n\nConfirme seu e-mail para ativar sua conta:\n${link("/verify-email", token)}\n\nO link vale por 24 horas.`,
  });

export const sendPasswordResetEmail = (to: string, name: string, token: string) =>
  sendEmail({
    to,
    subject: "Redefinição de senha",
    text: `Olá, ${name}.\n\nPara definir uma nova senha acesse:\n${link("/set-password", token)}\n\nO link vale por 1 hora. Se você não pediu, ignore este e-mail.`,
  });

export const sendInviteEmail = (to: string, name: string, establishment: string, token: string) =>
  sendEmail({
    to,
    subject: `Convite para ${establishment}`,
    text: `Olá, ${name}.\n\nVocê foi convidado para ${establishment}. Defina sua senha para acessar:\n${link("/set-password", token)}\n\nO link vale por 7 dias.`,
  });
