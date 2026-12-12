export const GRACE_DAYS = 5;

export type AccessPhase = "TRIAL" | "ACTIVE" | "GRACE" | "READ_ONLY";

export type AccessState = {
  phase: AccessPhase;
  expiresAt: Date | null;
  graceEndsAt: Date | null;
  canWrite: boolean;
};

type Sub = { status: "TRIALING" | "ACTIVE" | "SUSPENDED"; trialEndsAt: Date; validUntil: Date | null };

export function accessState(sub: Sub, now = new Date()): AccessState {
  if (sub.status === "SUSPENDED") return { phase: "READ_ONLY", expiresAt: null, graceEndsAt: null, canWrite: false };

  const expiresAt = sub.status === "TRIALING" ? sub.trialEndsAt : sub.validUntil;
  if (!expiresAt) return { phase: "ACTIVE", expiresAt: null, graceEndsAt: null, canWrite: true };

  const graceEndsAt = new Date(expiresAt.getTime() + GRACE_DAYS * 86_400_000);
  const phase: AccessPhase =
    now <= expiresAt ? (sub.status === "TRIALING" ? "TRIAL" : "ACTIVE") : now <= graceEndsAt ? "GRACE" : "READ_ONLY";
  return { phase, expiresAt, graceEndsAt, canWrite: phase !== "READ_ONLY" };
}
