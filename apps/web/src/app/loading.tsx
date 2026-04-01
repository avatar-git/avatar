export default function Loading() {
  return (
    <div className="min-h-screen bg-bg-primary flex items-center justify-center">
      <div className="flex flex-col items-center gap-6">
        {/* Animated logo pulse */}
        <div className="relative">
          <div className="w-12 h-12 rounded-xl bg-[rgba(29,29,31,0.06)] flex items-center justify-center animate-pulse">
            <span className="text-lg font-bold text-text-primary">
              M
            </span>
          </div>
        </div>

        {/* Loading bar */}
        <div className="w-48 h-0.5 bg-[rgba(0,0,0,0.06)] rounded-full overflow-hidden">
          <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-[#1D1D1F] to-transparent rounded-full animate-[shimmer_1.5s_ease-in-out_infinite]" />
        </div>

        <span className="text-xs text-text-secondary tracking-wider uppercase">Loading</span>
      </div>
    </div>
  );
}
