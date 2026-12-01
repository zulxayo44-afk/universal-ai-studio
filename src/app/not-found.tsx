import Link from "next/link";

export default function NotFound() {
  return (
    <div className="glow flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-6xl font-bold gradient-text">404</p>
      <p className="text-muted">This page doesn&apos;t exist.</p>
      <Link href="/" className="btn-ghost">Go home</Link>
    </div>
  );
}
