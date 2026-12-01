import "server-only";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import ffmpegStatic from "ffmpeg-static";

function ffmpegBin() {
  const bin = process.env.FFMPEG_PATH || (ffmpegStatic as unknown as string | null);
  if (!bin) throw new Error("ffmpeg is not available on this server. Set FFMPEG_PATH or deploy on a Node host.");
  return bin;
}

export function runFfmpeg(args: string[], timeoutMs = 10 * 60_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(ffmpegBin(), ["-hide_banner", "-y", ...args]);
    let stderr = "";
    const timer = setTimeout(() => {
      p.kill("SIGKILL");
      reject(new Error("ffmpeg timed out"));
    }, timeoutMs);
    p.stderr.on("data", (d) => {
      stderr += d.toString();
      if (stderr.length > 200_000) stderr = stderr.slice(-100_000);
    });
    p.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    p.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stderr);
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-800)}`));
    });
  });
}

export function parseDuration(ffmpegStderr: string): number | null {
  const m = ffmpegStderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** Probe media duration (seconds) from a buffer. */
export async function probeDuration(buf: Buffer, ext = "mp4"): Promise<number | null> {
  const dir = await mkdtemp(path.join(tmpdir(), "uas-probe-"));
  try {
    const f = path.join(dir, `in.${ext}`);
    await writeFile(f, buf);
    const out = await new Promise<string>((resolve) => {
      const p = spawn(ffmpegBin(), ["-hide_banner", "-i", f]);
      let s = "";
      p.stderr.on("data", (d) => (s += d.toString()));
      p.on("close", () => resolve(s));
      p.on("error", () => resolve(s));
    });
    return parseDuration(out);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export type ExportScene = { video: Buffer; audio?: Buffer | null };

/**
 * Render final movie: normalize each scene clip to the same size/fps, lay scene dialogue on top,
 * concatenate in timeline order, then mix an optional background music bed underneath.
 */
export async function renderMovie(opts: {
  scenes: ExportScene[];
  music?: Buffer | null;
  width: number;
  height: number;
  musicVolume?: number;
}): Promise<Buffer> {
  if (opts.scenes.length === 0) throw new Error("No animated scenes to export.");
  const dir = await mkdtemp(path.join(tmpdir(), "uas-export-"));
  const { width: W, height: H } = opts;
  try {
    const parts: string[] = [];
    for (let i = 0; i < opts.scenes.length; i++) {
      const s = opts.scenes[i];
      const vin = path.join(dir, `s${i}.mp4`);
      await writeFile(vin, s.video);
      const out = path.join(dir, `p${i}.mp4`);
      const dur = (await probeDuration(s.video)) ?? 10; // hard cap so padded audio can never run forever
      const vf = `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=black,fps=24,format=yuv420p,setsar=1`;
      const args = ["-i", vin];
      if (s.audio) {
        const ain = path.join(dir, `a${i}.mp3`);
        await writeFile(ain, s.audio);
        args.push("-i", ain);
        args.push("-filter_complex", `[0:v]${vf}[v];[1:a]aresample=44100,apad[a]`, "-map", "[v]", "-map", "[a]");
      } else {
        args.push("-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100");
        args.push("-filter_complex", `[0:v]${vf}[v]`, "-map", "[v]", "-map", "1:a");
      }
      args.push("-t", dur.toFixed(3), "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", "-ar", "44100", "-ac", "2", "-b:a", "160k", out);
      await runFfmpeg(args);
      parts.push(out);
    }

    const list = path.join(dir, "list.txt");
    await writeFile(list, parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"));
    const joined = path.join(dir, "joined.mp4");
    await runFfmpeg(["-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", joined]);

    if (!opts.music) return await readFile(joined);

    const music = path.join(dir, "music.mp3");
    await writeFile(music, opts.music);
    const final = path.join(dir, "final.mp4");
    const vol = opts.musicVolume ?? 0.25;
    await runFfmpeg([
      "-i", joined,
      "-stream_loop", "-1", "-i", music,
      "-filter_complex", `[1:a]volume=${vol}[m];[0:a][m]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[a]`,
      "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", final,
    ]);
    return await readFile(final);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export function exportSize(aspect: string) {
  if (aspect === "9:16") return { width: 720, height: 1280 };
  if (aspect === "1:1") return { width: 960, height: 960 };
  return { width: 1280, height: 720 };
}
