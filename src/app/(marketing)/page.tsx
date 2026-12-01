import Link from "next/link";
import { ArrowRight, Check, Clapperboard, Film, ImageIcon, Mic, Users, Wand2, ShieldCheck, Layers } from "lucide-react";
import { Logo } from "@/components/logo";
import { getOptionalUser } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/env";
import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const FEATURES = [
  { icon: ImageIcon, title: "Image Studio", text: "Text-to-image with Nano Banana and Runway Gen-4, instruction-based editing, background removal and replacement, up to 4 variations." },
  { icon: Clapperboard, title: "Video Studio", text: "Text-to-video, image-to-video and video-to-video with Runway Gen-4.5, Veo 3.1 and Aleph. Camera moves, duration and aspect controls." },
  { icon: Users, title: "Character Library", text: "Save characters with reference images, face, hair, body and outfit. Reuse them for consistent faces across images, scenes and videos." },
  { icon: Mic, title: "Voice Studio", text: "Natural male and female voices in dozens of languages via ElevenLabs. Single voice-over or multi-speaker dialogue. Download as MP3." },
  { icon: Film, title: "Cartoon Studio", text: "Story → script → storyboard → scene images → animation → dialogue → music → one exported MP4, all on a timeline." },
  { icon: Layers, title: "Async job engine", text: "Every generation is a tracked job with progress, retry, download and save-to-library. Credits are charged only on success." },
];

const DEFAULT_PLANS = [
  { id: "free", name: "Free", monthly_credits: 50, price_cents: 0, features: ["50 credits on sign-up", "Image generation", "Voice generation"] },
  { id: "creator", name: "Creator", monthly_credits: 1000, price_cents: 1900, features: ["1,000 credits / month", "All image & video tools", "Cartoon Studio"] },
  { id: "studio", name: "Studio", monthly_credits: 5000, price_cents: 7900, features: ["5,000 credits / month", "Priority queue", "Commercial usage"] },
];

async function plans() {
  if (!isSupabaseConfigured()) return DEFAULT_PLANS;
  try {
    const { data } = await adminClient().from("plans").select("*").eq("is_active", true).order("sort_order");
    return (data as typeof DEFAULT_PLANS | null)?.length ? (data as typeof DEFAULT_PLANS) : DEFAULT_PLANS;
  } catch {
    return DEFAULT_PLANS;
  }
}

export default async function Landing() {
  const [user, planList] = await Promise.all([getOptionalUser().catch(() => null), plans()]);
  return (
    <div className="glow min-h-screen">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="hidden gap-7 text-sm text-muted md:flex">
          <a href="#features" className="hover:text-white">Features</a>
          <a href="#how" className="hover:text-white">How it works</a>
          <a href="#pricing" className="hover:text-white">Pricing</a>
        </nav>
        <div className="flex gap-2">
          {user ? (
            <Link href="/dashboard" className="btn-primary">Open studio <ArrowRight className="h-4 w-4" /></Link>
          ) : (
            <>
              <Link href="/login" className="btn-ghost hidden sm:inline-flex">Log in</Link>
              <Link href="/signup" className="btn-primary">Start free</Link>
            </>
          )}
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-5 pb-20 pt-14 text-center sm:pt-24">
        <span className="chip inline-flex items-center gap-2 text-violet-200"><Wand2 className="h-3.5 w-3.5" /> Gemini · Runway · ElevenLabs in one workspace</span>
        <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight text-white sm:text-6xl">
          Your entire <span className="gradient-text">AI creative studio</span>,<br className="hidden sm:block" /> from first image to finished movie.
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-base text-muted sm:text-lg">
          Generate and edit images, animate them into video, give characters a consistent look and a voice, and assemble complete animated films — in one place.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={user ? "/dashboard" : "/signup"} className="btn-primary px-6 py-3 text-base">Create for free <ArrowRight className="h-4 w-4" /></Link>
          <a href="#features" className="btn-ghost px-6 py-3 text-base">Explore features</a>
        </div>
        <div className="mx-auto mt-14 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
          {["Text → Image", "Image → Video", "Character lock", "Story → Movie"].map((t, i) => (
            <div key={t} className="card aspect-[4/3] overflow-hidden p-0">
              <div className={`flex h-full items-end bg-gradient-to-br p-3 text-left text-xs font-semibold text-white ${["from-violet-600/40 to-fuchsia-500/10","from-sky-600/40 to-indigo-500/10","from-fuchsia-600/40 to-violet-500/10","from-indigo-600/40 to-sky-500/10"][i]}`}>{t}</div>
            </div>
          ))}
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-5 py-16">
        <h2 className="text-center text-3xl font-bold text-white">Everything you need to create</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-muted">Each tool talks to a real provider API through a secure server — no fake demos.</p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card p-6 transition hover:border-accent/40">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-accent/30 to-accent-2/20 text-violet-200"><Icon className="h-5 w-5" /></span>
              <h3 className="mt-4 font-semibold text-white">{title}</h3>
              <p className="mt-1.5 text-sm text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how" className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-center text-3xl font-bold text-white">From story to screen in 5 steps</h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-5">
          {["Write your story", "AI writes the script & storyboard", "Generate consistent scene art", "Animate scenes + add voices", "Add music & export MP4"].map((s, i) => (
            <li key={s} className="card p-5">
              <span className="text-xs font-bold text-violet-300">STEP {i + 1}</span>
              <p className="mt-2 text-sm font-medium text-white">{s}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="pricing" className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-center text-3xl font-bold text-white">Simple credit-based pricing</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-muted">Pay only for successful generations. Failed jobs are never charged.</p>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {planList.map((p, i) => (
            <div key={p.id} className={`card p-6 ${i === 1 ? "border-accent/60 shadow-xl shadow-accent/10" : ""}`}>
              <p className="font-semibold text-white">{p.name}</p>
              <p className="mt-3 text-4xl font-bold text-white">${(p.price_cents / 100).toFixed(0)}<span className="text-sm font-normal text-muted">/mo</span></p>
              <p className="mt-1 text-sm text-violet-300">{p.monthly_credits.toLocaleString()} credits</p>
              <ul className="mt-5 space-y-2 text-sm text-muted">
                {(p.features as string[]).map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />{f}</li>)}
              </ul>
              <Link href={user ? "/billing" : "/signup"} className={`${i === 1 ? "btn-primary" : "btn-ghost"} mt-6 w-full`}>{p.price_cents === 0 ? "Start free" : `Choose ${p.name}`}</Link>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-5 py-16">
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <ShieldCheck className="h-8 w-8 text-emerald-300" />
          <h3 className="text-xl font-bold text-white">Built secure by default</h3>
          <p className="max-w-xl text-sm text-muted">API keys never leave the server. Row-level security on every table, validated inputs, rate limiting, sniffed file uploads, and atomic credit transactions.</p>
        </div>
      </section>

      <footer className="border-t border-line py-8 text-center text-xs text-muted">© {new Date().getFullYear()} Universal AI Studio</footer>
    </div>
  );
}
