import Link from "next/link";
import { KeyRound } from "lucide-react";

export function ProviderNotice({ name, envVar, configured }: { name: string; envVar: string; configured: boolean }) {
  if (configured) return null;
  return (
    <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
      <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-semibold">{name} is not connected</p>
        <p className="text-amber-200/80">
          This tool needs the <code className="rounded bg-black/30 px-1">{envVar}</code> server variable. Nothing will be generated until it is set.{" "}
          <Link href="/setup" className="underline">See setup instructions</Link>.
        </p>
      </div>
    </div>
  );
}
