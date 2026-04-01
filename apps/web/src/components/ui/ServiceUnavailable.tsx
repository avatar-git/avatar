'use client';

interface ServiceUnavailableProps {
  service: string;
  endpoint: string;
  description?: string;
}

export default function ServiceUnavailable({ service, endpoint, description }: ServiceUnavailableProps) {
  return (
    <div
      className="bg-white rounded-[28px] border border-red-200 p-6 shadow-[0_10px_40px_rgba(0,0,0,0.04)]"
      role="alert"
    >
      <div className="flex items-start gap-4">
        {/* Server-off icon */}
        <div className="flex-shrink-0 text-red-500 mt-0.5" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="2" width="20" height="8" rx="2" />
            <rect x="2" y="14" width="20" height="8" rx="2" />
            <line x1="6" y1="6" x2="6.01" y2="6" />
            <line x1="6" y1="18" x2="6.01" y2="18" />
            {/* Diagonal cross to indicate "off" */}
            <line x1="2" y1="2" x2="22" y2="22" strokeWidth="2" stroke="#EF4444" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[#1D1D1F] font-semibold text-sm mb-1">{service} Unavailable</h3>
          {description && (
            <p className="text-[#6E6E73] text-sm mb-3">{description}</p>
          )}
          <p className="text-[#6E6E73] text-sm">
            This feature requires <span className="text-[#1D1D1F] font-medium">{service}</span> at{' '}
            <code className="text-xs bg-red-50 px-1.5 py-0.5 rounded text-red-600 break-all">
              {endpoint}
            </code>.
          </p>
          <div className="mt-3 inline-flex items-center gap-2 text-xs text-red-600">
            <span className="w-2 h-2 rounded-full bg-red-500" aria-hidden="true" />
            Status: Not connected
          </div>
        </div>
      </div>
    </div>
  );
}
