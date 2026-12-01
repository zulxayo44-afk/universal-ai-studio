import { describe, expect, it } from "vitest";
import { computeCost } from "@/lib/pricing";
import { parseScript, videoRatioFor } from "@/lib/cartoon";
import { runwayTag } from "@/lib/providers/runway";
import { sniffMime, assertOwnedPath } from "@/lib/storage";
import { parseDuration } from "@/lib/media";
import { imageRequestSchema, videoRequestSchema, voiceRequestSchema, sceneSchema } from "@/lib/validation";
import { VIDEO_MODELS } from "@/lib/catalog";

describe("pricing", () => {
  it("computes each unit", () => {
    expect(computeCost({ credits: 4, unit: "per_output" }, { outputs: 3 })).toBe(12);
    expect(computeCost({ credits: 10, unit: "per_second" }, { seconds: 4.2 })).toBe(50);
    expect(computeCost({ credits: 2, unit: "per_1k_chars" }, { chars: 0 })).toBe(2);
    expect(computeCost({ credits: 2, unit: "per_1k_chars" }, { chars: 2001 })).toBe(6);
    expect(computeCost({ credits: 6, unit: "flat" }, {})).toBe(6);
    expect(computeCost({ credits: 4, unit: "per_output" }, { outputs: 0 })).toBe(4);
  });
});

describe("script parsing", () => {
  it("parses fenced JSON and clamps durations", () => {
    const s = parseScript('```json\n{"title":"T","scenes":[{"title":"A","visual":"v","duration_seconds":30,"dialogue":[{"character":"Bo","line":"Hi"}]},{"visual":"w","duration_seconds":"1"}]}\n```');
    expect(s.scenes).toHaveLength(2);
    expect(s.scenes[0].duration_seconds).toBe(10);
    expect(s.scenes[1].duration_seconds).toBe(2);
    expect(s.scenes[0].dialogue[0].character).toBe("Bo");
  });
  it("rejects non-scripts", () => {
    expect(() => parseScript("sorry I can't")).toThrow();
    expect(() => parseScript('{"scenes":[]}')).toThrow();
  });
  it("maps ratios", () => {
    expect(videoRatioFor("9:16")).toBe("720:1280");
    expect(videoRatioFor("16:9")).toBe("1280:720");
  });
});

describe("runway tags", () => {
  it("produces valid tags", () => {
    for (const n of ["Luna", "Ли", "9lives", "A", "Super Long Character Name Here"]) {
      const t = runwayTag(n, 0);
      expect(t).toMatch(/^[A-Za-z][A-Za-z0-9_]{2,15}$/);
    }
  });
});

describe("uploads", () => {
  it("sniffs real magic bytes", () => {
    expect(sniffMime(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("image/png");
    expect(sniffMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("image/jpeg");
    expect(sniffMime(Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypmp42"), Buffer.alloc(4)]))).toBe("video/mp4");
    expect(sniffMime(Buffer.from("<html><script>alert(1)</script>"))).toBeNull();
  });
  it("blocks access to other users' files", () => {
    expect(() => assertOwnedPath("u1", "u2/uploads/x.png")).toThrow();
    expect(() => assertOwnedPath("u1", "u1/../u2/x.png")).toThrow();
    expect(() => assertOwnedPath("u1", "u1/uploads/x.png")).not.toThrow();
  });
});

describe("ffmpeg duration parsing", () => {
  it("reads Duration", () => {
    expect(parseDuration("  Duration: 00:01:05.50, start: 0")).toBeCloseTo(65.5);
    expect(parseDuration("nothing")).toBeNull();
  });
});

describe("validation", () => {
  it("applies defaults and limits", () => {
    const r = imageRequestSchema.parse({ operation: "text_to_image", prompt: "cat" });
    expect(r.provider).toBe("gemini");
    expect(r.count).toBe(1);
    expect(() => imageRequestSchema.parse({ operation: "text_to_image", prompt: "cat", count: 9 })).toThrow();
    expect(() => imageRequestSchema.parse({ operation: "hack", prompt: "x" })).toThrow();
    expect(() => videoRequestSchema.parse({ operation: "text_to_video", model: "gen4.5", ratio: "16:9" })).toThrow();
    expect(() => voiceRequestSchema.parse({ mode: "tts", text: "x".repeat(6000) })).toThrow();
    expect(() => sceneSchema.parse({ position: 0, duration_seconds: 99 })).toThrow();
  });
  it("catalog is internally consistent", () => {
    for (const m of VIDEO_MODELS) for (const op of m.ops) expect(m.ratios[op]).toBeDefined();
  });
});
