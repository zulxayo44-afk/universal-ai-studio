import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ffmpeg from "ffmpeg-static";
import { renderMovie, probeDuration, exportSize } from "@/lib/media";

const bin = ffmpeg as unknown as string;
const dir = mkdtempSync(path.join(tmpdir(), "uas-test-"));
function make(args: string[], name: string) {
  const out = path.join(dir, name);
  execFileSync(bin, ["-hide_banner", "-loglevel", "error", "-y", ...args, out]);
  return readFileSync(out);
}

describe("movie export (real ffmpeg)", () => {
  it("joins scenes of different sizes, overlays dialogue and mixes music", async () => {
    // Scene 1: 1280x720 silent clip (like Runway output), Scene 2: 960x960 clip, different fps
    const v1 = make(["-f", "lavfi", "-i", "testsrc=size=1280x720:rate=24:duration=3", "-pix_fmt", "yuv420p", "-c:v", "libx264"], "v1.mp4");
    const v2 = make(["-f", "lavfi", "-i", "testsrc2=size=960x960:rate=30:duration=2", "-pix_fmt", "yuv420p", "-c:v", "libx264"], "v2.mp4");
    const speech = make(["-f", "lavfi", "-i", "sine=frequency=440:duration=1.5", "-c:a", "libmp3lame"], "a1.mp3");
    const music = make(["-f", "lavfi", "-i", "sine=frequency=220:duration=2", "-c:a", "libmp3lame"], "m.mp3");

    const out = await renderMovie({ scenes: [{ video: v1, audio: speech }, { video: v2 }], music, ...exportSize("16:9") });
    expect(out.length).toBeGreaterThan(10_000);
    const d = await probeDuration(out);
    expect(d).toBeGreaterThan(4.8);
    expect(d).toBeLessThan(5.4);
    const f = path.join(dir, "out.mp4");
    writeFileSync(f, out);
    let info = "";
    try { execFileSync(bin, ["-hide_banner", "-i", f]); } catch (e) { info = String((e as { stderr: Buffer }).stderr); }
    expect(info).toMatch(/Video: h264.*1280x720/);
    expect(info).toMatch(/Audio: aac.*44100 Hz, stereo/);
  });

  it("works without music or dialogue", async () => {
    const v = make(["-f", "lavfi", "-i", "testsrc=size=720x1280:rate=24:duration=2", "-pix_fmt", "yuv420p", "-c:v", "libx264"], "p.mp4");
    const out = await renderMovie({ scenes: [{ video: v }, { video: v }], ...exportSize("9:16") });
    const d = await probeDuration(out);
    expect(d).toBeGreaterThan(3.8);
  });
});
