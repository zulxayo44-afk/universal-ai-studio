import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";

export const BUCKET = "media";

const EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};

export const ALLOWED_UPLOAD_TYPES = Object.keys(EXT);

export function extFor(mime: string) {
  return EXT[mime] ?? "bin";
}

export function kindFor(mime: string): "image" | "video" | "audio" {
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  return "audio";
}

/** Every stored path must start with the owner's user id. */
export function assertOwnedPath(userId: string, path: string) {
  if (!path.startsWith(`${userId}/`) || path.includes("..")) {
    throw new HttpError(403, "You do not have access to this file.");
  }
}

export async function putObject(path: string, data: Buffer | Uint8Array, contentType: string) {
  const { error } = await adminClient().storage.from(BUCKET).upload(path, data, { contentType, upsert: false });
  if (error) throw new Error(`Storage upload failed: ${error.message}`);
  return path;
}

export async function getObject(path: string) {
  const { data, error } = await adminClient().storage.from(BUCKET).download(path);
  if (error || !data) throw new Error(`Storage download failed: ${error?.message ?? "not found"}`);
  return { buffer: Buffer.from(await data.arrayBuffer()), mime: data.type || "application/octet-stream" };
}

export async function signedUrl(path: string, expiresIn = 60 * 60) {
  const { data, error } = await adminClient().storage.from(BUCKET).createSignedUrl(path, expiresIn);
  if (error || !data) throw new Error(`Could not sign URL: ${error?.message}`);
  return data.signedUrl;
}

export async function signedUrls(paths: string[], expiresIn = 60 * 60) {
  if (paths.length === 0) return {} as Record<string, string>;
  const { data } = await adminClient().storage.from(BUCKET).createSignedUrls(paths, expiresIn);
  const map: Record<string, string> = {};
  (data ?? []).forEach((d) => {
    if (d.path && d.signedUrl) map[d.path] = d.signedUrl;
  });
  return map;
}

/** Download a provider output (temporary URL) and persist it in our bucket. */
export async function persistRemote(url: string, destPrefix: string, fallbackMime: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch provider output (${res.status})`);
  const mime = (res.headers.get("content-type") ?? fallbackMime).split(";")[0].trim() || fallbackMime;
  const buf = Buffer.from(await res.arrayBuffer());
  const path = `${destPrefix}.${extFor(mime)}`;
  await putObject(path, buf, mime);
  return { path, mime };
}

/** Sniff magic bytes so a renamed file can't masquerade as an image/video. */
export function sniffMime(buf: Buffer): string | null {
  const h = buf.subarray(0, 16);
  if (h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47) return "image/png";
  if (h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff) return "image/jpeg";
  if (h.toString("ascii", 0, 4) === "RIFF" && h.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (h.toString("ascii", 0, 4) === "RIFF" && h.toString("ascii", 8, 12) === "WAVE") return "audio/wav";
  if (h.toString("ascii", 4, 8) === "ftyp") {
    const brand = h.toString("ascii", 8, 12);
    return brand.startsWith("qt") ? "video/quicktime" : "video/mp4";
  }
  if (h[0] === 0x1a && h[1] === 0x45 && h[2] === 0xdf && h[3] === 0xa3) return "video/webm";
  if (h.toString("ascii", 0, 3) === "ID3" || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0)) return "audio/mpeg";
  return null;
}
