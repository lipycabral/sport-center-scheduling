export const WEEKDAYS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];

export const SKIP_LABEL: Record<string, string> = {
  CONFLICT: "horário já ocupado",
  BLOCKED: "quadra bloqueada",
  PAST: "data no passado",
  CLOSED: "quadra fechada nesse dia",
  OUTSIDE_HOURS: "fora do horário de funcionamento",
  COURT_INACTIVE: "quadra inativa",
  TOO_SOON: "antecedência mínima não respeitada",
  TOO_FAR: "além do prazo máximo para reservar",
  DURATION: "duração não permitida",
  LIMIT: "limite de reservas ativas atingido",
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

const ORDINAL = ["", "1ª", "2ª", "3ª", "4ª", "5ª"];

export function skippedLine(key: string, reason: string, nth: number, weekday: number) {
  const [y, m, d] = key.split("-").map(Number);
  if (reason === "NO_SUCH_DATE") {
    const month = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
    return `${month}: não tem a ${ORDINAL[nth]} ${WEEKDAYS[weekday]} do mês.`;
  }
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}: ${SKIP_LABEL[reason] ?? "não foi possível reservar"}.`;
}
