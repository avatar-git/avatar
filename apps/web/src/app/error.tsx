"use client";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen bg-[#0A0E17] flex items-center justify-center px-4">
      <div className="text-center max-w-lg">
        {/* Error icon */}
        <div className="w-16 h-16 mx-auto mb-6 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
          <svg className="w-8 h-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
          </svg>
        </div>

        <h2 className="text-xl font-semibold text-white mb-2">Something went wrong</h2>
        <p className="text-sm text-slate-400 mb-2 leading-relaxed">
          An unexpected error occurred. This has been logged and our team will look into it.
        </p>

        {error.message && (
          <div className="mb-6 px-4 py-3 rounded-lg bg-red-500/5 border border-red-500/10">
            <code className="text-xs text-red-300/80 font-mono break-all">{error.message}</code>
          </div>
        )}

        {/* Suggestions */}
        <div className="mb-8 text-left bg-white/[0.02] rounded-xl p-4 border border-white/5">
          <p className="text-xs font-medium text-slate-300 mb-3">Try these steps:</p>
          <ul className="space-y-2 text-xs text-slate-400">
            <li className="flex items-start gap-2">
              <span className="text-cyan-400 mt-0.5">1.</span>
              Refresh the page and try again
            </li>
            <li className="flex items-start gap-2">
              <span className="text-cyan-400 mt-0.5">2.</span>
              Clear your browser cache and reload
            </li>
            <li className="flex items-start gap-2">
              <span className="text-cyan-400 mt-0.5">3.</span>
              Try using a different browser (Chrome 113+ recommended)
            </li>
            <li className="flex items-start gap-2">
              <span className="text-cyan-400 mt-0.5">4.</span>
              Ensure WebGL 2.0 is enabled in your browser settings
            </li>
          </ul>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="px-6 py-2.5 rounded-full text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 shadow-lg shadow-indigo-500/25 transition-all"
          >
            Try Again
          </button>
          <a
            href="/"
            className="px-6 py-2.5 rounded-full text-sm text-slate-400 bg-white/5 border border-white/10 hover:bg-white/10 hover:text-white transition-all"
          >
            Go Home
          </a>
        </div>
      </div>
    </div>
  );
}
