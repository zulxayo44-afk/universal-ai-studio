"use client";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-xl font-semibold text-white">Something went wrong</p>
      <p className="max-w-md text-sm text-muted">{error.digest ? `Reference: ${error.digest}` : "Please try again."}</p>
      <button className="btn-primary" onClick={reset}>Try again</button>
    </div>
  );
}
