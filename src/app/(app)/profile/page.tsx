import { requirePageUser } from "@/lib/auth";
import { getAccount } from "@/lib/account";
import { adminClient } from "@/lib/supabase/admin";
import { PageHeader, Stat, Badge } from "@/components/ui";
import { ProfileForm } from "./form";

export const metadata = { title: "Profile" };

export default async function Profile() {
  const user = await requirePageUser("/profile");
  const db = adminClient();
  const [acct, profile, gens, chars] = await Promise.all([
    getAccount(user.id),
    db.from("profiles").select("full_name, created_at").eq("id", user.id).single(),
    db.from("generations").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "succeeded"),
    db.from("characters").select("id", { count: "exact", head: true }).eq("user_id", user.id),
  ]);
  const p = profile.data as { full_name: string | null; created_at: string } | null;
  return (
    <div className="max-w-3xl">
      <PageHeader title="Profile" />
      <div className="card mb-6 flex items-center gap-4 p-5">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-accent to-accent-2 text-xl font-bold text-white">{(p?.full_name ?? user.email)[0]?.toUpperCase()}</div>
        <div>
          <p className="text-lg font-semibold text-white">{p?.full_name ?? "—"}</p>
          <p className="text-sm text-muted">{user.email}</p>
          <div className="mt-1 flex gap-1.5"><Badge tone="violet">{acct.planName}</Badge>{user.role === "admin" && <Badge tone="amber">Admin</Badge>}</div>
        </div>
      </div>
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Generations" value={gens.count ?? 0} />
        <Stat label="Characters" value={chars.count ?? 0} />
        <Stat label="Member since" value={p ? new Date(p.created_at).toLocaleDateString() : "—"} />
      </div>
      <ProfileForm initialName={p?.full_name ?? ""} />
    </div>
  );
}
