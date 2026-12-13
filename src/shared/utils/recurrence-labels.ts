import { weekdayOf } from "./time";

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

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export type Recurrence = { frequency: "WEEKLY" | "MONTHLY"; repeats: number };

export function recurrenceSummary(frequency: "WEEKLY" | "MONTHLY", repeats: number, date: string, time: string) {
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const weekday = valid ? WEEKDAYS[weekdayOf(date)] : null;
  const nth = valid ? Math.ceil(Number(date.slice(8)) / 7) : 0;
  const at = time ? ` às ${time}` : "";
  const total = `${repeats + 1} reservas no total`;
  if (frequency === "WEEKLY") return `Toda ${weekday ?? "semana"}${at}, por mais ${plural(repeats, "semana", "semanas")} (${total}).`;
  const when = weekday ? `${ORDINAL[nth]} ${weekday} do mês` : "mesma posição no mês";
  const extra = nth === 5 ? " Meses sem a 5ª ocorrência serão avisados e pulados." : "";
  return `Todo mês na ${when}${at}, por mais ${plural(repeats, "mês", "meses")} (${total}).${extra}`;
}

export function parseRecurrence(q: { recurrence?: string; repeats?: string }, max: number): Recurrence | null {
  if (q.recurrence !== "WEEKLY" && q.recurrence !== "MONTHLY") return null;
  const repeats = Math.min(max, Math.max(1, Number(q.repeats) || 4));
  return { frequency: q.recurrence, repeats };
}

export const recurrenceQuery = (r: Recurrence | null) => (r ? `&recurrence=${r.frequency}&repeats=${r.repeats}` : "");
