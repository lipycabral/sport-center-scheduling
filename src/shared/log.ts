type Level = "info" | "warn" | "error";

const write = (level: Level, msg: string, fields: Record<string, unknown>) => {
  const line = JSON.stringify({ level, msg, time: new Date().toISOString(), ...fields });
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
};

export const log = {
  info: (msg: string, fields: Record<string, unknown> = {}) => write("info", msg, fields),
  warn: (msg: string, fields: Record<string, unknown> = {}) => write("warn", msg, fields),
  error: (msg: string, fields: Record<string, unknown> = {}) => write("error", msg, fields),
};

export const errorFields = (err: unknown) => (err instanceof Error ? { error: err.name, message: err.message, stack: err.stack?.split("\n").slice(0, 6).join("\n") } : { error: String(err) });
