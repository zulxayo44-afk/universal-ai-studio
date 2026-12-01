import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { env, isSupabaseConfigured } from "@/lib/env";
import { HttpError } from "@/lib/http";

export type SessionUser = {
  id: string;
  email: string;
  role: "user" | "admin";
  fullName: string | null;
};

async function loadUser(): Promise<SessionUser | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const admin = adminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("role, full_name, is_banned")
    .eq("id", data.user.id)
    .maybeSingle();
  const p = profile as { role: "user" | "admin"; full_name: string | null; is_banned: boolean } | null;
  if (p?.is_banned) return null;

  const email = (data.user.email ?? "").toLowerCase();
  if (env.allowedEmails.length && !env.allowedEmails.includes(email)) return null;

  let role = p?.role ?? "user";
  // Bootstrap the owner/admins from ADMIN_EMAILS (once): promote and give a large personal credit balance.
  if (role !== "admin" && email && env.adminEmails.includes(email)) {
    await admin.from("profiles").update({ role: "admin" } as never).eq("id", data.user.id);
    await admin.rpc("adjust_credits" as never, {
      p_user: data.user.id, p_delta: 100000, p_kind: "admin_adjustment", p_note: "Owner credits", p_actor: data.user.id,
    } as never);
    role = "admin";
  }
  return { id: data.user.id, email: data.user.email ?? "", role, fullName: p?.full_name ?? null };
}

/** For pages: redirect to login when signed out. */
export async function requirePageUser(next = "/dashboard") {
  if (!isSupabaseConfigured()) redirect("/setup");
  const user = await loadUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export async function requirePageAdmin() {
  const user = await requirePageUser("/admin");
  if (user.role !== "admin") redirect("/dashboard");
  return user;
}

/** For API routes: throw 401/403. */
export async function requireApiUser() {
  if (!isSupabaseConfigured()) throw new HttpError(503, "Supabase is not configured. See /setup.", "not_configured");
  const user = await loadUser();
  if (!user) throw new HttpError(401, "Please sign in.", "unauthorized");
  return user;
}

export async function requireApiAdmin() {
  const user = await requireApiUser();
  if (user.role !== "admin") throw new HttpError(403, "Admin only.", "forbidden");
  return user;
}

export async function getOptionalUser() {
  return loadUser();
}
