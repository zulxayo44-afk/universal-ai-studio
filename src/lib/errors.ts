import "server-only";
import { adminClient } from "@/lib/supabase/admin";

export async function logError(entry: {
  message: string;
  userId?: string | null;
  generationId?: string | null;
  provider?: string | null;
  route?: string | null;
  context?: unknown;
}) {
  try {
    await adminClient().from("error_logs").insert({
      message: entry.message.slice(0, 2000),
      user_id: entry.userId ?? null,
      generation_id: entry.generationId ?? null,
      provider: entry.provider ?? null,
      route: entry.route ?? null,
      context: (entry.context ?? null) as never,
    } as never);
  } catch (e) {
    console.error("[logError] failed", e);
  }
}
