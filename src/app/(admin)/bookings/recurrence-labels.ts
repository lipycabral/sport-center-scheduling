export const WEEKDAYS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

export const SKIP_LABEL: Record<string, string> = {
  CONFLICT: "horário já ocupado",
  BLOCKED: "quadra bloqueada",
  PAST: "data no passado",
  CLOSED: "quadra fechada nesse dia",
  OUTSIDE_HOURS: "fora do horário de funcionamento",
  COURT_INACTIVE: "quadra inativa",
  TOO_SOON: "antecedência mínima não respeitada",
  TOO_FAR: "além do limite de dias futuros",
  DURATION: "duração não permitida",
};

type Skipped = { date: string | null; month: string; reason: string };

export const encodeSkipped = (skipped: Skipped[]) => skipped.map((s) => `${s.date ?? s.month}.${s.reason}`).join(",");

const ENTRY = /^(\d{4}-\d{2}(?:-\d{2})?)\.([A-Z_]{3,20})$/;

export function decodeSkipped(raw: string | undefined) {
  return (raw ?? "")
    .split(",")
    .slice(0, 60)
    .map((part) => ENTRY.exec(part))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ key: m[1], reason: m[2] }));
}
