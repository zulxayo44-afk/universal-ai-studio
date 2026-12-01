import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

process.env.GEMINI_API_KEY = "g-key";
process.env.RUNWAYML_API_SECRET = "rw-key";
process.env.ELEVENLABS_API_KEY = "el-key";

type Call = { url: string; init: RequestInit };
let calls: Call[] = [];
let responder: (c: Call) => Response;

beforeEach(() => {
  calls = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const c = { url: String(url), init };
    calls.push(c);
    return responder(c);
  });
});

let gemini: typeof import("@/lib/providers/gemini");
let runway: typeof import("@/lib/providers/runway");
let eleven: typeof import("@/lib/providers/elevenlabs");
beforeAll(async () => {
  gemini = await import("@/lib/providers/gemini");
  runway = await import("@/lib/providers/runway");
  eleven = await import("@/lib/providers/elevenlabs");
});

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString("base64");
const jsonRes = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

describe("Gemini adapter", () => {
  it("sends documented request and skips thought images", async () => {
    responder = () => jsonRes({ candidates: [{ content: { parts: [
      { inline_data: { mime_type: "image/png", data: "AAAA" }, thought: true },
      { text: "here you go" },
      { inline_data: { mime_type: "image/png", data: png } },
    ] } }] });
    const out = await gemini.geminiGenerateImage({ model: "gemini-3.1-flash-image", prompt: "a cat", aspectRatio: "16:9", imageSize: "2K", images: [{ mime: "image/jpeg", data: Buffer.from("x") }] });
    expect(out).toHaveLength(1);
    expect(out[0].buffer.subarray(0, 4).toString("hex")).toBe("89504e47");
    const c = calls[0];
    expect(c.url).toBe("https://generativelanguage.googleapis.com/v1/models/gemini-3.1-flash-image:generateContent");
    expect((c.init.headers as Record<string, string>)["x-goog-api-key"]).toBe("g-key");
    const body = JSON.parse(String(c.init.body));
    expect(body.contents[0].parts[0].text).toBe("a cat");
    expect(body.contents[0].parts[1].inline_data.mime_type).toBe("image/jpeg");
    expect(body.generationConfig.responseFormat.image).toEqual({ aspectRatio: "16:9", imageSize: "2K" });
  });

  it("falls back to the v1beta imageConfig shape on 400", async () => {
    responder = (c) => c.url.includes("/v1/") ? jsonRes({ error: { message: "Unknown name responseFormat" } }, 400)
      : jsonRes({ candidates: [{ content: { parts: [{ inlineData: { mimeType: "image/png", data: png } }] } }] });
    const out = await gemini.geminiGenerateImage({ model: "m", prompt: "p", aspectRatio: "1:1" });
    expect(out).toHaveLength(1);
    expect(calls[1].url).toContain("/v1beta/");
    expect(JSON.parse(String(calls[1].init.body)).generationConfig.imageConfig).toEqual({ aspectRatio: "1:1" });
  });

  it("surfaces safety blocks and auth errors clearly", async () => {
    responder = () => jsonRes({ promptFeedback: { blockReason: "SAFETY" } });
    await expect(gemini.geminiGenerateImage({ model: "m", prompt: "p" })).rejects.toThrow(/safety/i);
    responder = () => jsonRes({ error: { message: "API key not valid" } }, 403);
    await expect(gemini.geminiGenerateImage({ model: "m", prompt: "p" })).rejects.toThrow(/403.*API key not valid/);
  });
});

describe("Runway adapter", () => {
  it("starts tasks with the version header and strips undefined fields", async () => {
    responder = () => jsonRes({ id: "task-1" });
    const id = await runway.runway.imageToVideo({ model: "gen4.5", promptImage: "https://x/img.png", promptText: "move", ratio: "1280:720", duration: 5, seed: undefined });
    expect(id).toBe("task-1");
    const c = calls[0];
    expect(c.url).toBe("https://api.dev.runwayml.com/v1/image_to_video");
    const h = c.init.headers as Record<string, string>;
    expect(h.Authorization).toBe("Bearer rw-key");
    expect(h["X-Runway-Version"]).toBe("2024-11-06");
    expect(JSON.parse(String(c.init.body))).toEqual({ model: "gen4.5", promptImage: "https://x/img.png", promptText: "move", ratio: "1280:720", duration: 5 });
  });

  it("maps task statuses", async () => {
    const cases: [unknown, string][] = [
      [{ status: "PENDING" }, "pending"], [{ status: "THROTTLED" }, "pending"], [{ status: "RUNNING", progress: 0.4 }, "running"],
      [{ status: "SUCCEEDED", output: ["https://out/v.mp4"] }, "succeeded"], [{ status: "FAILED", failure: "Moderation", failureCode: "SAFETY" }, "failed"],
    ];
    for (const [res, expected] of cases) {
      responder = () => jsonRes(res);
      const r = await runway.runway.getTask("t");
      expect(r.status).toBe(expected);
      if (expected === "running") expect(r.progress).toBe(0.4);
      if (expected === "succeeded") expect(r.urls).toEqual(["https://out/v.mp4"]);
      if (expected === "failed") expect(r.error).toContain("Moderation");
    }
  });
});

describe("ElevenLabs adapter", () => {
  it("calls TTS with xi-api-key and returns mp3", async () => {
    responder = () => new Response(Buffer.from("ID3audio"), { status: 200, headers: { "content-type": "audio/mpeg" } });
    const out = await eleven.textToSpeech({ voiceId: "voice1", text: "Salom", modelId: "eleven_multilingual_v2", stability: 0.5, similarity: 0.75 });
    expect(out.mime).toBe("audio/mpeg");
    expect(calls[0].url).toBe("https://api.elevenlabs.io/v1/text-to-speech/voice1?output_format=mp3_44100_128");
    expect((calls[0].init.headers as Record<string, string>)["xi-api-key"]).toBe("el-key");
    expect(JSON.parse(String(calls[0].init.body))).toMatchObject({ text: "Salom", model_id: "eleven_multilingual_v2" });
  });
  it("sends dialogue inputs", async () => {
    responder = () => new Response(Buffer.from("x"), { status: 200 });
    await eleven.textToDialogue([{ text: "Hi", voice_id: "a" }, { text: "Hey", voice_id: "b" }]);
    expect(calls[0].url).toContain("/v1/text-to-dialogue");
    expect(JSON.parse(String(calls[0].init.body)).inputs).toHaveLength(2);
  });
});
