import Link from "next/link";
import { Sparkles } from "lucide-react";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 font-bold tracking-tight text-white">
      <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-2 shadow-lg shadow-accent/30">
        <Sparkles className="h-4 w-4" />
      </span>
      <span className="whitespace-nowrap"><span className="hidden sm:inline">Universal </span><span className="gradient-text">AI Studio</span></span>
    </Link>
  );
}
