import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Security & Trust — Morphaze",
  description:
    "How Morphaze protects your data. Browser-first privacy model, GDPR readiness, infrastructure overview, and security contact.",
};

const PRIVACY_FEATURES = [
  {
    title: "Photos Stay in Your Browser",
    description:
      "On the Free tier, your photos are never uploaded to any server. The DECA encoder and FLAME reconstruction run entirely in the browser via ONNX Runtime Web. Photos are processed in local memory and discarded after mesh generation.",
    note: "Pro and Enterprise tiers that use server-side features (VRM/FBX export, batch processing) do upload images to our processing servers. These are deleted within 24 hours of processing.",
  },
  {
    title: "No Tracking of Biometric Data",
    description:
      "We do not store, index, or train on your facial geometry. FLAME parameters generated during avatar creation are ephemeral unless you explicitly choose to save your avatar to your account.",
  },
  {
    title: "No Third-Party Analytics on Studio",
    description:
      "The avatar studio does not load third-party analytics, ad trackers, or social media pixels. We use basic, privacy-respecting server logs for operational monitoring only.",
  },
] as const;

const INFRASTRUCTURE = [
  {
    title: "Vercel Edge Network",
    description:
      "The web application is deployed on Vercel with global edge distribution. HTTPS everywhere, HTTP/2, and automatic DDoS mitigation.",
  },
  {
    title: "Cloudflare R2",
    description:
      "ONNX model files and static assets are served from Cloudflare R2 with public read access. No authentication tokens are exposed to the client for model downloads.",
  },
  {
    title: "WASM Sandboxing",
    description:
      "ONNX Runtime Web runs inside a WebAssembly sandbox. ML inference is isolated from the main thread and cannot access DOM or network APIs directly.",
  },
  {
    title: "COEP/COOP Headers",
    description:
      "Cross-Origin Embedder Policy and Cross-Origin Opener Policy headers are set globally to enable SharedArrayBuffer for WASM multi-threading while maintaining cross-origin isolation.",
  },
] as const;

const COMPLIANCE = [
  {
    title: "GDPR Ready",
    description:
      "Data minimization by design. Browser-first processing means personal data (photos) do not leave the user's device on the Free tier. For server-side processing, we provide data processing agreements and support right-to-deletion requests.",
  },
  {
    title: "Data Residency",
    description:
      "Vercel and Cloudflare distribute content globally. For Enterprise customers requiring data residency in specific regions (EU, US, APAC), we offer dedicated deployment configurations.",
  },
  {
    title: "Penetration Testing",
    description:
      "We conduct regular security assessments. Enterprise customers can request access to our latest penetration test summary under NDA.",
  },
] as const;

export default function SecurityPage() {
  return (
    <div className="relative">
      {/* Hero */}
      <section className="relative overflow-hidden py-24 sm:py-32 lg:py-40">
        <div className="hero-glow top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="badge-primary inline-flex mb-6">Trust & Security</div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-[family-name:var(--font-manrope)] text-gradient-primary leading-tight">
            Privacy by Architecture
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Browser-first is not just a performance choice — it is a privacy decision.
            When ML inference runs in your browser, your photos never leave your device.
          </p>
        </div>
      </section>

      {/* Browser-First Privacy */}
      <section className="py-24 sm:py-32">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              How We Handle Your Data
            </h2>
          </div>
          <div className="space-y-6">
            {PRIVACY_FEATURES.map((feature) => (
              <div key={feature.title} className="glass-card p-8">
                <h3 className="text-xl font-semibold text-white mb-3 font-[family-name:var(--font-manrope)]">
                  {feature.title}
                </h3>
                <p className="text-slate-400 text-sm leading-relaxed">{feature.description}</p>
                {"note" in feature && feature.note && (
                  <p className="text-slate-500 text-xs mt-3 border-l-2 border-white/[0.08] pl-4">
                    {feature.note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Infrastructure */}
      <section className="py-24 sm:py-32">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Infrastructure
            </h2>
            <p className="mt-4 text-slate-400 max-w-xl mx-auto">
              Our stack is built on established, security-audited platforms.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-6">
            {INFRASTRUCTURE.map((item) => (
              <div key={item.title} className="glass-card-hover p-6">
                <h3 className="text-lg font-semibold text-white mb-2 font-[family-name:var(--font-manrope)]">
                  {item.title}
                </h3>
                <p className="text-slate-400 text-sm leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Compliance */}
      <section className="py-24 sm:py-32">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Compliance
            </h2>
          </div>
          <div className="space-y-6">
            {COMPLIANCE.map((item) => (
              <div key={item.title} className="glass-card p-8">
                <h3 className="text-xl font-semibold text-white mb-3 font-[family-name:var(--font-manrope)]">
                  {item.title}
                </h3>
                <p className="text-slate-400 text-sm leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Security Contact */}
      <section className="py-24 sm:py-32">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
            Report a Vulnerability
          </h2>
          <p className="mt-4 text-slate-400 text-lg leading-relaxed">
            If you discover a security vulnerability, please report it responsibly.
            We appreciate your help keeping Morphaze safe for everyone.
          </p>
          <div className="mt-8 glass-card p-6 inline-block">
            <p className="text-sm text-slate-400 mb-2">Security contact</p>
            <a
              href="mailto:security@morphaze.com"
              className="text-accent-primary font-mono text-lg hover:underline"
            >
              security@morphaze.com
            </a>
          </div>
          <p className="mt-6 text-sm text-slate-500">
            We aim to acknowledge reports within 24 hours and provide a resolution timeline within 72 hours.
          </p>
        </div>
      </section>
    </div>
  );
}
