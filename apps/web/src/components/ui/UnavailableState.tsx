"use client";

interface UnavailableStateProps {
  serviceName: string;
  dependency: string;
  description?: string;
}

export default function UnavailableState({
  serviceName,
  dependency,
  description,
}: UnavailableStateProps) {
  return (
    <div className="flex items-center justify-center min-h-[320px] w-full px-4">
      <div className="bg-slate-900/50 border border-white/[0.06] rounded-xl p-8 max-w-md w-full text-center">
        {/* Server-off icon */}
        <div className="mx-auto mb-6 flex items-center justify-center w-14 h-14 rounded-xl bg-white/[0.04] border border-white/[0.06]">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="text-slate-500"
          >
            <rect x="2" y="2" width="20" height="8" rx="2" ry="2" />
            <rect x="2" y="14" width="20" height="8" rx="2" ry="2" />
            <line x1="6" y1="6" x2="6.01" y2="6" />
            <line x1="6" y1="18" x2="6.01" y2="18" />
            {/* Diagonal "off" slash */}
            <line
              x1="3"
              y1="21"
              x2="21"
              y2="3"
              stroke="currentColor"
              strokeWidth="2"
              className="text-red-400/70"
            />
          </svg>
        </div>

        <h3 className="text-base font-semibold text-white mb-1.5">
          {serviceName} Unavailable
        </h3>

        <p className="text-sm text-slate-400 mb-3">
          Requires <span className="text-slate-300 font-medium">{dependency}</span>
        </p>

        {description && (
          <p className="text-xs text-slate-500 leading-relaxed">{description}</p>
        )}
      </div>
    </div>
  );
}
