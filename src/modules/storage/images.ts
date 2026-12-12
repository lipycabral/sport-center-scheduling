import { randomUUID } from "node:crypto";
import { storage } from "@/infrastructure/storage";
import { badRequest } from "@/shared/errors/app-error";

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

function sniff(b: Uint8Array): { ext: string; mime: string } | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: "png", mime: "image/png" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  const riff = String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP";
  return riff ? { ext: "webp", mime: "image/webp" } : null;
}

export async function uploadImage(tenantId: string, folder: "courts" | "logos", file: File | Blob | null | undefined) {
  if (!file || file.size === 0) throw badRequest("Image file is required");
  if (file.size > MAX_IMAGE_BYTES) throw badRequest("Image must be at most 2 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes);
  if (!kind) throw badRequest("Only PNG, JPEG or WebP images are accepted");
  return storage().put(`${tenantId}/${folder}/${randomUUID()}.${kind.ext}`, bytes, kind.mime);
}

export const removeImage = (url: string | null | undefined) => (url ? storage().remove(url) : Promise.resolve());
