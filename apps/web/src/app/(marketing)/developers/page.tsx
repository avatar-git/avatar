import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Developers — Morphaze",
  description:
    "Integrate 3D avatar creation into your app with the Morphaze SDK. TypeScript-first, iframe embed, REST API.",
};

const CODE_INSTALL = `npm install @morphaze/avatar-sdk`;

const CODE_TYPESCRIPT = `import { AvatarEditor } from '@morphaze/avatar-sdk';

const editor = new AvatarEditor({
  apiKey: 'your-api-key',
  container: document.getElementById('avatar-root'),
  onExport: (result) => {
    console.log('GLB URL:', result.glbUrl);
    console.log('Blendshapes:', result.blendshapes);
  },
});

editor.open();`;

const CODE_IFRAME = `<!-- Embed the Morphaze avatar editor as an iframe -->
<iframe
  src="https://morphaze.com/embed/avatar-editor?key=YOUR_API_KEY"
  width="100%"
  height="700"
  allow="camera; microphone"
  style="border: none; border-radius: 12px;"
></iframe>

<script>
  window.addEventListener('message', (event) => {
    if (event.data.type === 'morphaze:export') {
      console.log('Avatar exported:', event.data.payload);
    }
  });
</script>`;

const API_ENDPOINTS = [
  {
    method: "POST",
    path: "/api/v1/avatars",
    description: "Create a new avatar from an uploaded photo. Returns a job ID for polling.",
  },
  {
    method: "GET",
    path: "/api/v1/avatars/:id",
    description: "Retrieve avatar status and download URLs (GLB, VRM, FBX).",
  },
  {
    method: "POST",
    path: "/api/v1/avatars/:id/export",
    description: "Request server-side export to VRM or FBX format.",
  },
  {
    method: "GET",
    path: "/api/v1/avatars/:id/blendshapes",
    description: "Get the 52 ARKit blendshape weights for the avatar.",
  },
  {
    method: "POST",
    path: "/api/v1/batch",
    description: "Batch process up to 50 photos in a single request. Enterprise tier only.",
  },
  {
    method: "GET",
    path: "/api/v1/usage",
    description: "Query current period usage, quota, and billing summary.",
  },
] as const;

const API_PRICING = [
  {
    tier: "Free",
    price: "$0",
    calls: "50 API calls/month",
    features: ["GLB export only", "Single photo input", "Community support"],
  },
  {
    tier: "Pro",
    price: "$800/mo",
    calls: "10,000 API calls/month",
    features: [
      "GLB + VRM + FBX export",
      "All capture modes",
      "Batch processing (up to 10)",
      "Email support",
      "Webhook notifications",
    ],
  },
  {
    tier: "Enterprise",
    price: "Custom",
    calls: "Unlimited",
    features: [
      "All Pro features",
      "Batch processing (up to 50)",
      "MetaHuman DNA export",
      "White-label embed",
      "Dedicated support",
      "SLA guarantee",
    ],
  },
] as const;

function MethodBadge({ method }: { method: string }) {
  const colors: Record<string, string> = {
    GET: "text-emerald-300 bg-emerald-500/15",
    POST: "text-indigo-300 bg-indigo-500/15",
    PUT: "text-amber-300 bg-amber-500/15",
    DELETE: "text-red-300 bg-red-500/15",
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded text-xs font-mono font-bold ${colors[method] ?? colors.GET}`}>
      {method}
    </span>
  );
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  return (
    <div className="glass-card overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-white/[0.06]">
        <span className="text-xs text-slate-500 font-mono">{language}</span>
      </div>
      <pre className="p-4 overflow-x-auto text-sm leading-relaxed">
        <code className="text-slate-300 font-mono">{code}</code>
      </pre>
    </div>
  );
}

export default function DevelopersPage() {
  return (
    <div className="relative">
      {/* Hero */}
      <section className="relative overflow-hidden py-24 sm:py-32 lg:py-40">
        <div className="hero-glow top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="badge-primary inline-flex mb-6">Developer Platform</div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-[family-name:var(--font-manrope)] text-gradient-primary leading-tight">
            Build with Morphaze
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Add 3D avatar creation to your app. TypeScript SDK, iframe embed, or REST API.
            Start with 50 free API calls per month.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <a href="/developer" className="btn-primary text-base px-8 py-3">
              Get API Key
            </a>
            <a href="/docs" className="btn-secondary text-base px-8 py-3">
              Read the Docs
            </a>
          </div>
        </div>
      </section>

      {/* Quick Start */}
      <section className="py-24 sm:py-32">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Quick Start
            </h2>
          </div>

          <div className="space-y-8">
            <div>
              <h3 className="text-lg font-semibold text-white mb-3 font-[family-name:var(--font-manrope)]">
                1. Install the SDK
              </h3>
              <CodeBlock code={CODE_INSTALL} language="bash" />
            </div>

            <div>
              <h3 className="text-lg font-semibold text-white mb-3 font-[family-name:var(--font-manrope)]">
                2. Initialize the Editor (TypeScript)
              </h3>
              <CodeBlock code={CODE_TYPESCRIPT} language="typescript" />
            </div>

            <div>
              <h3 className="text-lg font-semibold text-white mb-3 font-[family-name:var(--font-manrope)]">
                Or: Embed via iframe
              </h3>
              <CodeBlock code={CODE_IFRAME} language="html" />
            </div>
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* API Reference */}
      <section className="py-24 sm:py-32">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              REST API
            </h2>
            <p className="mt-4 text-slate-400 max-w-xl mx-auto">
              JSON over HTTPS. API key authentication via header. Rate limited per plan.
            </p>
          </div>
          <div className="glass-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th className="text-left p-4 text-slate-400 font-medium">Method</th>
                    <th className="text-left p-4 text-slate-400 font-medium">Endpoint</th>
                    <th className="text-left p-4 text-slate-400 font-medium">Description</th>
                  </tr>
                </thead>
                <tbody>
                  {API_ENDPOINTS.map((ep) => (
                    <tr key={`${ep.method}-${ep.path}`} className="border-b border-white/[0.04] last:border-0">
                      <td className="p-4">
                        <MethodBadge method={ep.method} />
                      </td>
                      <td className="p-4 font-mono text-xs text-slate-300">{ep.path}</td>
                      <td className="p-4 text-slate-400">{ep.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* API Pricing */}
      <section className="py-24 sm:py-32">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              API Pricing
            </h2>
            <p className="mt-4 text-slate-400">
              Pay for what you use. Scale when you need to.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {API_PRICING.map((plan) => (
              <div
                key={plan.tier}
                className={`glass-card-hover p-8 ${plan.tier === "Pro" ? "ring-1 ring-accent-primary/50" : ""}`}
              >
                <h3 className="text-xl font-bold text-white font-[family-name:var(--font-manrope)]">
                  {plan.tier}
                </h3>
                <p className="text-3xl font-bold text-gradient-accent mt-2 font-[family-name:var(--font-manrope)]">
                  {plan.price}
                </p>
                <p className="text-sm text-slate-400 mt-1">{plan.calls}</p>
                <ul className="mt-6 space-y-3">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-slate-300">
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        className="text-emerald-400 shrink-0 mt-0.5"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 sm:py-32">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
            Start Building
          </h2>
          <p className="mt-4 text-slate-400 text-lg">
            Get your API key and make your first avatar creation call in minutes.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
            <a href="/developer" className="btn-primary text-base px-10 py-3.5">
              Get API Key
            </a>
            <a href="/docs" className="btn-secondary text-base px-8 py-3">
              Documentation
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
