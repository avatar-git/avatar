import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Enterprise — Morphaze",
  description:
    "White-label avatar creation for teams and enterprises. Custom domains, SLA guarantees, dedicated support, and on-premise deployment.",
};

const CAPABILITIES = [
  {
    title: "White-Label Embed",
    description:
      "Remove all Morphaze branding. Customize colors, fonts, and logo. Embed the editor seamlessly in your product with your own domain.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <line x1="8" y1="21" x2="16" y2="21" />
        <line x1="12" y1="17" x2="12" y2="21" />
      </svg>
    ),
  },
  {
    title: "Custom Domain",
    description:
      "Serve the avatar editor from your own domain (e.g., avatars.yourcompany.com). Full DNS configuration support with SSL provisioning.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="12" cy="12" r="10" />
        <line x1="2" y1="12" x2="22" y2="12" />
        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
      </svg>
    ),
  },
  {
    title: "SLA Guarantee",
    description:
      "99.9% uptime SLA with financial credits for downtime. Dedicated status page and priority incident response.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    ),
  },
  {
    title: "Dedicated Support",
    description:
      "Named support engineer with direct Slack/Teams channel. Response time under 2 hours for critical issues during business hours.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    title: "Integration Services",
    description:
      "Our team helps integrate Morphaze into your existing pipeline. Unreal Engine, Unity, custom game engines, and web frameworks supported.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <polyline points="16 18 22 12 16 6" />
        <polyline points="8 6 2 12 8 18" />
      </svg>
    ),
  },
  {
    title: "On-Premise Deployment",
    description:
      "Run the full Morphaze pipeline on your own infrastructure. Docker images provided for the ML inference server and Blender worker.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="2" y="2" width="20" height="8" rx="2" />
        <rect x="2" y="14" width="20" height="8" rx="2" />
        <line x1="6" y1="6" x2="6.01" y2="6" strokeWidth="2" />
        <line x1="6" y1="18" x2="6.01" y2="18" strokeWidth="2" />
      </svg>
    ),
  },
  {
    title: "Batch Processing",
    description:
      "Process up to 50 avatars per batch request. Ideal for onboarding flows, game character creation, and workforce identity platforms.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="3" y="3" width="7" height="7" />
        <rect x="14" y="3" width="7" height="7" />
        <rect x="3" y="14" width="7" height="7" />
        <rect x="14" y="14" width="7" height="7" />
      </svg>
    ),
  },
  {
    title: "MetaHuman DNA Export",
    description:
      "Export FLAME parameters mapped to MetaHuman Creator topology. Requires server-side Blender worker for conforming the mesh.",
    icon: (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="12" cy="8" r="5" />
        <path d="M20 21a8 8 0 0 0-16 0" />
      </svg>
    ),
  },
] as const;

const LOGOS_PLACEHOLDER = [
  "Gaming Studios",
  "Social Platforms",
  "AR/VR Companies",
  "Enterprise IT",
  "Digital Fashion",
  "Telecommunications",
] as const;

export default function EnterprisePage() {
  return (
    <div className="relative">
      {/* Hero */}
      <section className="relative overflow-hidden py-24 sm:py-32 lg:py-40">
        <div className="hero-glow top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="badge-primary inline-flex mb-6">Enterprise</div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-[family-name:var(--font-manrope)] text-gradient-primary leading-tight">
            Avatar Creation
            <br />
            at Enterprise Scale
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed">
            White-label embedding, SLA guarantees, dedicated support, and on-premise deployment.
            Built for teams that need full control.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <a href="/contact" className="btn-primary text-base px-8 py-3">
              Contact Sales
            </a>
            <a href="/pricing" className="btn-secondary text-base px-8 py-3">
              View Pricing
            </a>
          </div>
        </div>
      </section>

      {/* Industry Categories */}
      <section className="py-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-center text-sm text-slate-500 mb-8">Designed for teams across</p>
          <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10">
            {LOGOS_PLACEHOLDER.map((name) => (
              <span
                key={name}
                className="text-sm text-slate-500 font-medium px-4 py-2 glass-surface"
              >
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Capabilities */}
      <section className="py-24 sm:py-32">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Enterprise Capabilities
            </h2>
            <p className="mt-4 text-slate-400 max-w-xl mx-auto">
              Everything in Pro, plus full control over branding, deployment, and support.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {CAPABILITIES.map((cap) => (
              <div key={cap.title} className="glass-card-hover p-6">
                <div className="text-accent-secondary mb-4">{cap.icon}</div>
                <h3 className="text-base font-semibold text-white mb-2 font-[family-name:var(--font-manrope)]">
                  {cap.title}
                </h3>
                <p className="text-slate-400 text-sm leading-relaxed">{cap.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* SLA Details */}
      <section className="py-24 sm:py-32">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Service Level Agreement
            </h2>
          </div>
          <div className="glass-card p-8 sm:p-12">
            <div className="grid sm:grid-cols-3 gap-8 text-center">
              <div>
                <p className="text-3xl font-bold text-gradient-accent font-[family-name:var(--font-manrope)]">
                  99.9%
                </p>
                <p className="text-sm text-slate-400 mt-2">Uptime guarantee</p>
              </div>
              <div>
                <p className="text-3xl font-bold text-gradient-accent font-[family-name:var(--font-manrope)]">
                  &lt; 2 hrs
                </p>
                <p className="text-sm text-slate-400 mt-2">Critical issue response</p>
              </div>
              <div>
                <p className="text-3xl font-bold text-gradient-accent font-[family-name:var(--font-manrope)]">
                  Dedicated
                </p>
                <p className="text-sm text-slate-400 mt-2">Support engineer</p>
              </div>
            </div>
            <p className="text-sm text-slate-500 mt-8 text-center">
              Financial credits for downtime exceeding SLA. Custom terms available for regulated industries.
            </p>
          </div>
        </div>
      </section>

      {/* Contact CTA */}
      <section className="py-24 sm:py-32">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
            Let&apos;s Talk
          </h2>
          <p className="mt-4 text-slate-400 text-lg">
            Tell us about your use case and team size. We will put together a custom plan that fits.
          </p>
          <div className="mt-8">
            <a href="/contact" className="btn-primary text-base px-10 py-3.5">
              Contact Sales
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
