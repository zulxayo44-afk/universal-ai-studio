import "server-only";
import { after } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/http";
import { logError } from "@/lib/errors";
import { putObject, persistRemote, extFor, signedUrls } from "@/lib/storage";
import { runway } from "@/lib/providers/runway";
import { ProviderError, ProviderNotConfiguredError, type BinaryOutput } from "@/lib/providers/types";

export type GenerationKind = "image" | "video" | "audio" | "text";

export type Generation = {
  id: string;
  user_id: string;
  project_id: string | null;
  kind: GenerationKind;
  operation: string;
  provider: string;
  model: string | null;
  prompt: string | null;
  params: Record<string, unknown>;
  status: "queued" | "processing" | "finalizing" | "succeeded" | "failed" | "cancelled";
  progress: number | null;
  provider_task_id: string | null;
  outputs: { path: string; mime: string }[];
  result_text: unknown;
  error: string | null;
  cost_credits: number;
  credit_state: "none" | "reserved" | "captured" | "released";
  saved: boolean;
  retry_of: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
};

const db = () => adminClient();

/** Create a job row and atomically reserve its credits. Throws 402 if the balance is too low. */
export async function createGeneration(input: {
  userId: string;
  kind: GenerationKind;
  operation: string;
  provider: string;
  model?: string | null;
  prompt?: string | null;
  params: Record<string, unknown>;
  projectId?: string | null;
  cost: number;
  retryOf?: string | null;
}): Promise<Generation> {
  const { data, error } = await db()
    .from("generations")
    .insert({
      user_id: input.userId,
      kind: input.kind,
      operation: input.operation,
      provider: input.provider,
      model: input.model ?? null,
      prompt: input.prompt ?? null,
      params: input.params,
      project_id: input.projectId ?? null,
      retry_of: input.retryOf ?? null,
      status: "queued",
    } as never)
    .select("*")
    .single();
  if (error || !data) throw new Error(`Could not create job: ${error?.message}`);
  const gen = data as Generation;

  const { data: ok, error: rpcErr } = await db().rpc("reserve_credits" as never, { p_generation: gen.id, p_amount: input.cost } as never);
  if (rpcErr) {
    await db().from("generations").delete().eq("id", gen.id);
    throw new Error(`Credit reservation failed: ${rpcErr.message}`);
  }
  if (!ok) {
    await db().from("generations").delete().eq("id", gen.id);
    throw new HttpError(402, `Not enough credits. This generation costs ${input.cost} credits.`, "insufficient_credits");
  }
  return { ...gen, cost_credits: input.cost, credit_state: "reserved" };
}

async function update(id: string, patch: Partial<Generation>) {
  await db().from("generations").update(patch as never).eq("id", id);
}

async function settle(id: string, success: boolean, actual?: number) {
  const { error } = await db().rpc("settle_credits" as never, { p_generation: id, p_success: success, p_actual: actual ?? null } as never);
  if (error) await logError({ message: `settle_credits failed: ${error.message}`, generationId: id });
}

function friendly(err: unknown) {
  if (err instanceof ProviderNotConfiguredError) return err.message;
  if (err instanceof ProviderError) return err.message;
  if (err instanceof HttpError) return err.message;
  return (err as Error)?.message || "Unknown error";
}

export async function failGeneration(gen: Pick<Generation, "id" | "user_id" | "provider">, err: unknown, route?: string) {
  const message = friendly(err);
  await update(gen.id, { status: "failed", error: message, completed_at: new Date().toISOString() });
  await settle(gen.id, false);
  await logError({
    message,
    userId: gen.user_id,
    generationId: gen.id,
    provider: gen.provider,
    route,
    context: err instanceof ProviderError ? { status: err.status, retryable: err.retryable } : undefined,
  });
}

async function storeOutputs(gen: Generation, outputs: BinaryOutput[]) {
  const stored: { path: string; mime: string }[] = [];
  for (let i = 0; i < outputs.length; i++) {
    const o = outputs[i];
    const path = `${gen.user_id}/generations/${gen.id}/${i}.${extFor(o.mime)}`;
    await putObject(path, o.buffer, o.mime);
    stored.push({ path, mime: o.mime });
  }
  return stored;
}

export type SyncResult = { outputs?: BinaryOutput[]; text?: unknown; actualCost?: number };

/**
 * Run a provider call that returns its result directly (Gemini, ElevenLabs, ffmpeg export).
 * By default the work is scheduled with `after()` so the HTTP response returns immediately and the
 * client polls /api/jobs/:id. Pass `wait: true` when the caller needs the result inline.
 */
export async function runSync(gen: Generation, work: () => Promise<SyncResult>, opts: { wait?: boolean; route?: string } = {}) {
  const exec = async () => {
    await update(gen.id, { status: "processing", started_at: new Date().toISOString() });
    try {
      const result = await work();
      const outputs = result.outputs ? await storeOutputs(gen, result.outputs) : [];
      await update(gen.id, {
        status: "succeeded",
        outputs,
        result_text: (result.text ?? null) as never,
        progress: 1,
        completed_at: new Date().toISOString(),
      });
      await settle(gen.id, true, result.actualCost);
    } catch (err) {
      await failGeneration(gen, err, opts.route);
    }
  };
  if (opts.wait) await exec();
  else after(exec);
}

/** Start a provider task that is processed remotely (Runway). Polling happens in pollGeneration. */
export async function runAsync(gen: Generation, start: () => Promise<string>, route?: string) {
  try {
    const taskId = await start();
    await update(gen.id, { status: "processing", provider_task_id: taskId, started_at: new Date().toISOString(), progress: 0 });
  } catch (err) {
    await failGeneration(gen, err, route);
  }
}

const STALE_SYNC_MS = 15 * 60_000;
const STALE_ASYNC_MS = 60 * 60_000;

/** Advance a job: poll the remote task, persist outputs, settle credits. Safe to call concurrently. */
export async function pollGeneration(gen: Generation): Promise<Generation> {
  if (gen.status !== "processing" && gen.status !== "queued") return gen;
  const startedAt = new Date(gen.started_at ?? gen.created_at).getTime();

  // Sync jobs: nothing to poll, but don't leave them hanging forever if the worker died.
  if (!gen.provider_task_id) {
    if (Date.now() - startedAt > STALE_SYNC_MS) {
      const { data } = await db().from("generations").update({ status: "finalizing" } as never).eq("id", gen.id).in("status", ["queued", "processing"]).select("id");
      if (data && data.length) await failGeneration(gen, new Error("Generation timed out. Your credits were returned."));
      return reload(gen.id);
    }
    return gen;
  }

  if (gen.provider !== "runway") return gen;

  let poll;
  try {
    poll = await runway.getTask(gen.provider_task_id);
  } catch (err) {
    if (Date.now() - startedAt > STALE_ASYNC_MS) {
      await failGeneration(gen, err);
      return reload(gen.id);
    }
    return gen; // transient — try again on next poll
  }

  if (poll.status === "pending" || poll.status === "running") {
    if (poll.progress !== undefined && poll.progress !== gen.progress) await update(gen.id, { progress: poll.progress });
    return { ...gen, progress: poll.progress ?? gen.progress };
  }

  // Terminal: claim finalization exactly once.
  const { data: claimed } = await db()
    .from("generations")
    .update({ status: "finalizing" } as never)
    .eq("id", gen.id)
    .eq("status", "processing")
    .select("id");
  if (!claimed || claimed.length === 0) return reload(gen.id);

  if (poll.status === "succeeded" && poll.urls && poll.urls.length) {
    try {
      const fallbackMime = gen.kind === "image" ? "image/png" : "video/mp4";
      const outputs = [];
      for (let i = 0; i < poll.urls.length; i++) {
        outputs.push(await persistRemote(poll.urls[i], `${gen.user_id}/generations/${gen.id}/${i}`, fallbackMime));
      }
      await update(gen.id, { status: "succeeded", outputs, progress: 1, completed_at: new Date().toISOString() });
      await settle(gen.id, true);
    } catch (err) {
      await failGeneration(gen, err);
    }
  } else {
    await failGeneration(gen, new ProviderError("runway", poll.error ?? "Runway task did not succeed"));
  }
  return reload(gen.id);
}

export async function reload(id: string) {
  const { data } = await db().from("generations").select("*").eq("id", id).single();
  return data as unknown as Generation;
}

export async function getOwnedGeneration(userId: string, id: string) {
  const { data } = await db().from("generations").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!data) throw new HttpError(404, "Generation not found.");
  return data as Generation;
}

/** Attach short-lived signed URLs for display/download. */
export async function withUrls<T extends Pick<Generation, "outputs">>(rows: T[]) {
  const paths = rows.flatMap((r) => (r.outputs ?? []).map((o) => o.path));
  const urls = await signedUrls(paths);
  return rows.map((r) => ({ ...r, outputs: (r.outputs ?? []).map((o) => ({ ...o, url: urls[o.path] ?? null })) }));
}

export function publicGeneration(g: Generation) {
  const { provider_task_id: _t, ...rest } = g;
  void _t;
  return rest;
}
