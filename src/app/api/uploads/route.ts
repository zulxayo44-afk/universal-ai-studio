import { randomUUID } from "node:crypto";
import { handle, json, HttpError } from "@/lib/http";
import { requireApiUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { memoryLimit } from "@/lib/rate-limit";
import { adminClient } from "@/lib/supabase/admin";
import { ALLOWED_UPLOAD_TYPES, extFor, kindFor, putObject, signedUrl, sniffMime } from "@/lib/storage";

export const maxDuration = 60;

export const POST = handle(async (req: Request) => {
  const user = await requireApiUser();
  if (!memoryLimit(`upload:${user.id}`, 30)) throw new HttpError(429, "Too many uploads. Slow down a little.");

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "No file provided.");
  if (file.size === 0) throw new HttpError(400, "File is empty.");
  if (file.size > env.maxUploadBytes) throw new HttpError(413, `File too large (max ${Math.round(env.maxUploadBytes / 1048576)} MB).`);

  const buf = Buffer.from(await file.arrayBuffer());
  // Trust the bytes, not the browser-provided type or file name.
  const mime = sniffMime(buf);
  if (!mime || !ALLOWED_UPLOAD_TYPES.includes(mime)) {
    throw new HttpError(415, "Unsupported file. Use PNG, JPEG, WebP, MP4, MOV, WebM, MP3 or WAV.");
  }
  const kind = kindFor(mime);
  if (kind === "image" && buf.length > 20 * 1024 * 1024) throw new HttpError(413, "Images must be under 20 MB.");

  const path = `${user.id}/uploads/${randomUUID()}.${extFor(mime)}`;
  await putObject(path, buf, mime);
  const originalName = file.name.replace(/[^\w.\- ]/g, "").slice(0, 120);
  await adminClient().from("uploads").insert({ user_id: user.id, path, mime_type: mime, size_bytes: buf.length, kind, original_name: originalName } as never);
  return json({ path, mime, kind, url: await signedUrl(path) }, 201);
});

export const GET = handle(async (req: Request) => {
  const user = await requireApiUser();
  const kind = new URL(req.url).searchParams.get("kind");
  let q = adminClient().from("uploads").select("path, mime_type, kind, original_name, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(60);
  if (kind) q = q.eq("kind", kind);
  const { data } = await q;
  const rows = (data ?? []) as { path: string }[];
  const { signedUrls } = await import("@/lib/storage");
  const urls = await signedUrls(rows.map((r) => r.path));
  return json({ uploads: rows.map((r) => ({ ...r, url: urls[r.path] })) });
});
