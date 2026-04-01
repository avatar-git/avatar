import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-bg-primary flex items-center justify-center px-4">
      <div className="text-center max-w-md">
        {/* 404 heading */}
        <div className="relative mb-8">
          <h1 className="text-8xl font-bold text-gradient-primary">
            404
          </h1>
        </div>

        <h2 className="text-xl font-semibold text-text-primary mb-3">
          Page not found
        </h2>
        <p className="text-sm text-text-secondary mb-8 leading-relaxed">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
          Let&apos;s get you back on track.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/"
            className="btn-primary"
          >
            Create an Avatar
          </Link>
          <Link
            href="/dashboard"
            className="btn-secondary"
          >
            Go to Dashboard
          </Link>
        </div>

        <p className="mt-12 text-xs text-text-muted">
          Morphaze — The Future of Digital Identity
        </p>
      </div>
    </div>
  );
}
