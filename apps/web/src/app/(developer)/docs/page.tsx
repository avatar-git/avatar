"use client";

import Card from "@/components/ui/Card";

const QUICK_REFERENCE = [
  {
    title: "Create Avatar",
    method: "POST",
    path: "/v1/avatars",
    description: "Upload a photo and create a 3D avatar. Returns a job ID for polling.",
  },
  {
    title: "Get Avatar Status",
    method: "GET",
    path: "/v1/avatars/:id",
    description: "Check processing status and retrieve download URLs when complete.",
  },
  {
    title: "List Avatars",
    method: "GET",
    path: "/v1/avatars",
    description: "List all avatars for the authenticated project. Supports pagination.",
  },
  {
    title: "Export Avatar",
    method: "POST",
    path: "/v1/avatars/:id/export",
    description: "Export avatar in a specific format: GLB, VRM, or FBX.",
  },
  {
    title: "Delete Avatar",
    method: "DELETE",
    path: "/v1/avatars/:id",
    description: "Permanently delete an avatar and all associated assets.",
  },
  {
    title: "Create Webhook",
    method: "POST",
    path: "/v1/webhooks",
    description: "Register a URL to receive event notifications.",
  },
];

const COMMON_OPERATIONS = [
  {
    title: "Authentication",
    content: "Include your API key in the Authorization header: `Authorization: Bearer mk_...`",
  },
  {
    title: "Error Handling",
    content: "All errors return JSON with `error.code` and `error.message`. Use the code for programmatic handling.",
  },
  {
    title: "Rate Limits",
    content: "Default: 100 req/min for standard plans, 1000 req/min for enterprise. Check `X-RateLimit-*` headers.",
  },
  {
    title: "Pagination",
    content: "List endpoints accept `page` and `page_size` query parameters. Response includes `total` and `has_more`.",
  },
  {
    title: "Idempotency",
    content: "POST requests accept an `Idempotency-Key` header to prevent duplicate operations.",
  },
];

function methodColor(method: string): string {
  switch (method) {
    case "GET": return "text-cyan-400 bg-cyan-500/10";
    case "POST": return "text-green-400 bg-green-500/10";
    case "DELETE": return "text-red-400 bg-red-500/10";
    case "PUT": case "PATCH": return "text-amber-400 bg-amber-500/10";
    default: return "text-slate-400 bg-slate-500/10";
  }
}

export default function DocsPage() {
  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-white">Documentation</h1>
        <p className="text-slate-400 text-sm mt-1">
          API reference and common operations for the Morphaze Avatar API.
        </p>
      </div>

      {/* External docs link */}
      <Card>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-white font-medium text-sm">Full Documentation</p>
            <p className="text-slate-400 text-sm mt-1">
              Complete API reference, guides, and tutorials.
            </p>
          </div>
          <a
            href="https://docs.morphaze.com"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-accent-primary hover:bg-accent-primary/80 transition-colors focus:outline-none focus:ring-2 focus:ring-accent-primary/40 inline-flex items-center gap-2"
          >
            Visit docs.morphaze.com
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
              <polyline points="15 3 21 3 21 9" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
          </a>
        </div>
      </Card>

      {/* Quick Reference */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4">API Quick Reference</h2>
        <div className="space-y-3">
          {QUICK_REFERENCE.map((endpoint) => (
            <Card key={endpoint.path} padding="sm" hover>
              <div className="flex items-start gap-3">
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded shrink-0 mt-0.5 ${methodColor(endpoint.method)}`}>
                  {endpoint.method}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm text-white font-medium">{endpoint.title}</p>
                    <code className="text-xs text-slate-400 font-mono">{endpoint.path}</code>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{endpoint.description}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* Common Operations */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4">Common Operations</h2>
        <div className="space-y-3">
          {COMMON_OPERATIONS.map((op) => (
            <Card key={op.title} padding="sm">
              <p className="text-sm text-white font-medium">{op.title}</p>
              <p className="text-xs text-slate-400 mt-1">{op.content}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* SDKs */}
      <section>
        <h2 className="text-lg font-semibold text-white mb-4">SDKs &amp; Libraries</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Card padding="sm" hover>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-400 text-xs font-bold">
                TS
              </div>
              <div>
                <p className="text-sm text-white font-medium">TypeScript / JavaScript</p>
                <code className="text-xs text-slate-500">@morphaze/avatar-sdk</code>
              </div>
            </div>
          </Card>
          <Card padding="sm" hover>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-cyan-500/10 flex items-center justify-center text-cyan-400 text-xs font-bold">
                Re
              </div>
              <div>
                <p className="text-sm text-white font-medium">React Components</p>
                <code className="text-xs text-slate-500">@morphaze/avatar-sdk/react</code>
              </div>
            </div>
          </Card>
          <Card padding="sm" hover>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-green-500/10 flex items-center justify-center text-green-400 text-xs font-bold">
                C#
              </div>
              <div>
                <p className="text-sm text-white font-medium">Unity SDK</p>
                <code className="text-xs text-slate-500">com.morphaze.avatar-sdk</code>
              </div>
            </div>
          </Card>
          <Card padding="sm" hover>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-orange-500/10 flex items-center justify-center text-orange-400 text-xs font-bold">
                Sw
              </div>
              <div>
                <p className="text-sm text-white font-medium">iOS SDK</p>
                <code className="text-xs text-slate-500">AvatarSDK (Swift)</code>
              </div>
            </div>
          </Card>
        </div>
      </section>
    </div>
  );
}
