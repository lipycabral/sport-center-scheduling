import { readFile } from "node:fs/promises";
import { localPath } from "@/infrastructure/storage";
import { env } from "@/lib/env";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  if (env().STORAGE_DRIVER !== "local") return new Response("Not found", { status: 404 });
  const { path } = await ctx.params;
  const type = TYPES[path.at(-1)?.split(".").pop() ?? ""];
  if (!type) return new Response("Not found", { status: 404 });
  try {
    return new Response(new Uint8Array(await readFile(localPath(path.join("/")))), {
      headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=86400" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
