export default function Loading() {
  return (
    <div className="min-h-screen bg-[#0A0E17] flex items-center justify-center">
      <div className="flex flex-col items-center gap-6">
        {/* Animated logo pulse */}
        <div className="relative">
          <div className="w-12 h-12 rounded-xl bg-indigo-500/20 flex items-center justify-center animate-pulse">
            <span className="text-lg font-bold bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">
              M
            </span>
          </div>
          <div className="absolute inset-0 w-12 h-12 rounded-xl bg-indigo-500/10 blur-xl animate-pulse" />
        </div>

        {/* Loading bar */}
        <div className="w-48 h-0.5 bg-white/5 rounded-full overflow-hidden">
          <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-indigo-500 to-transparent rounded-full animate-[shimmer_1.5s_ease-in-out_infinite]" />
        </div>

        <span className="text-xs text-slate-500 tracking-wider uppercase">Loading</span>
      </div>
    </div>
  );
}
