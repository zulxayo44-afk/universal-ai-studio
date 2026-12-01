import "server-only";
import { env } from "@/lib/env";
import { providerFetch } from "./http";
import { ProviderError, ProviderNotConfiguredError, type BinaryOutput } from "./types";

const BASE = "https://generativelanguage.googleapis.com";

type Part = {
  text?: string;
  thought?: boolean;
  inline_data?: { mime_type: string; data: string };
  inlineData?: { mimeType: string; data: string };
};

function key() {
  if (!env.geminiKey) throw new ProviderNotConfiguredError("gemini");
  return env.geminiKey;
}

export type GeminiImageInput = {
  model: string;
  prompt: string;
  images?: { mime: string; data: Buffer }[];
  aspectRatio?: string;
  imageSize?: string;
};

function extractImages(json: unknown): { images: BinaryOutput[]; text: string } {
  const j = json as { candidates?: { content?: { parts?: Part[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string } };
  if (j.promptFeedback?.blockReason) {
    throw new ProviderError("gemini", `Prompt blocked by Gemini safety filters (${j.promptFeedback.blockReason}).`);
  }
  const parts = j.candidates?.[0]?.content?.parts ?? [];
  const images: BinaryOutput[] = [];
  let text = "";
  for (const p of parts) {
    if (p.thought) continue; // interim "thinking" images
    const inline = p.inline_data
      ? { mime: p.inline_data.mime_type, data: p.inline_data.data }
      : p.inlineData
        ? { mime: p.inlineData.mimeType, data: p.inlineData.data }
        : null;
    if (inline?.data) images.push({ buffer: Buffer.from(inline.data, "base64"), mime: inline.mime || "image/png" });
    else if (p.text) text += p.text;
  }
  if (images.length === 0) {
    const reason = j.candidates?.[0]?.finishReason;
    throw new ProviderError("gemini", `Gemini returned no image${reason ? ` (finish reason: ${reason})` : ""}. ${text}`.trim());
  }
  return { images, text };
}

/** One image per call. Uses the current documented REST shape, with a fallback to the legacy imageConfig shape. */
export async function geminiGenerateImage(input: GeminiImageInput): Promise<BinaryOutput[]> {
  const parts: Part[] = [{ text: input.prompt }];
  for (const img of input.images ?? []) {
    parts.push({ inline_data: { mime_type: img.mime, data: img.data.toString("base64") } });
  }
  const isLite = input.model.includes("lite");
  const imageOpts: Record<string, string> = {};
  if (input.aspectRatio) imageOpts.aspectRatio = input.aspectRatio;
  if (input.imageSize && !isLite && input.imageSize !== "1K") imageOpts.imageSize = input.imageSize;

  const headers = { "x-goog-api-key": key(), "Content-Type": "application/json" };

  const current = {
    contents: [{ parts }],
    generationConfig: { responseModalities: ["TEXT", "IMAGE"], responseFormat: { image: imageOpts } },
  };
  try {
    const res = await providerFetch("gemini", `${BASE}/v1/models/${encodeURIComponent(input.model)}:generateContent`, {
      method: "POST",
      headers,
      body: JSON.stringify(current),
      timeoutMs: 180_000,
    });
    return extractImages(await res.json()).images;
  } catch (e) {
    // Older API surface: v1beta + imageConfig. Only retry on request-shape errors.
    if (!(e instanceof ProviderError) || (e.status !== 400 && e.status !== 404)) throw e;
    const legacy = {
      contents: [{ parts }],
      generationConfig: { responseModalities: ["TEXT", "IMAGE"], imageConfig: imageOpts },
    };
    const res = await providerFetch("gemini", `${BASE}/v1beta/models/${encodeURIComponent(input.model)}:generateContent`, {
      method: "POST",
      headers,
      body: JSON.stringify(legacy),
      timeoutMs: 180_000,
    });
    return extractImages(await res.json()).images;
  }
}

/** Text generation, optionally constrained to JSON output. */
export async function geminiGenerateText(opts: { model: string; prompt: string; system?: string; json?: boolean }) {
  const body: Record<string, unknown> = {
    contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
    generationConfig: opts.json ? { responseMimeType: "application/json", temperature: 0.9 } : { temperature: 0.9 },
  };
  if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
  const res = await providerFetch("gemini", `${BASE}/v1beta/models/${encodeURIComponent(opts.model)}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
    timeoutMs: 120_000,
  });
  const j = (await res.json()) as { candidates?: { content?: { parts?: Part[] } }[] };
  const text = (j.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? "")
    .join("");
  if (!text) throw new ProviderError("gemini", "Gemini returned an empty response.");
  return text;
}
