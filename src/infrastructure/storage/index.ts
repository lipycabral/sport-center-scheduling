import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { env } from "@/lib/env";

export const LOCAL_ROOT = resolve(process.cwd(), ".uploads");

export interface Storage {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<string>;
  remove(url: string): Promise<void>;
}

export const localPath = (key: string) => {
  const full = resolve(LOCAL_ROOT, key);
  if (!full.startsWith(LOCAL_ROOT + sep)) throw new Error("invalid storage key");
  return full;
};

const local: Storage = {
  async put(key, bytes) {
    const file = localPath(key);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
    return `/uploads/${key}`;
  },
  async remove(url) {
    if (url.startsWith("/uploads/")) await rm(localPath(url.slice("/uploads/".length)), { force: true });
  },
};

const supabase: Storage = {
  async put(key, bytes, contentType) {
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_BUCKET } = env();
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${key}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": contentType, "x-upsert": "false" },
      body: bytes as BodyInit,
    });
    if (!res.ok) throw new Error(`storage upload responded ${res.status}`);
    return `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_BUCKET}/${key}`;
  },
  async remove(url) {
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_BUCKET } = env();
    const prefix = `${SUPABASE_URL}/storage/v1/object/public/${SUPABASE_BUCKET}/`;
    if (!url.startsWith(prefix)) return;
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${SUPABASE_BUCKET}/${url.slice(prefix.length)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
    });
    if (!res.ok && res.status !== 404) throw new Error(`storage delete responded ${res.status}`);
  },
};

export const storage = (): Storage => (env().STORAGE_DRIVER === "supabase" ? supabase : local);
