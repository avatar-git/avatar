import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#0A0E17] flex items-center justify-center px-4">
      <div className="text-center max-w-md">
        {/* Glowing 404 */}
        <div className="relative mb-8">
          <h1 className="text-8xl font-bold bg-gradient-to-r from-indigo-400 via-cyan-400 to-indigo-400 bg-clip-text text-transparent">
            404
          </h1>
          <div className="absolute inset-0 text-8xl font-bold text-indigo-500/10 blur-2xl select-none" aria-hidden="true">
            404
          </div>
        </div>

        <h2 className="text-xl font-semibold text-white mb-3">
          Page not found
        </h2>
        <p className="text-sm text-slate-400 mb-8 leading-relaxed">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
          Let&apos;s get you back on track.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/"
            className="px-6 py-2.5 rounded-full text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 shadow-lg shadow-indigo-500/25 transition-all"
          >
            Create an Avatar
          </Link>
          <Link
            href="/dashboard"
            className="px-6 py-2.5 rounded-full text-sm text-slate-400 bg-white/5 border border-white/10 hover:bg-white/10 hover:text-white transition-all"
          >
            Go to Dashboard
          </Link>
        </div>

        <p className="mt-12 text-xs text-slate-600">
          Morphaze — The Future of Digital Identity
        </p>
      </div>
    </div>
  );
}
