import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About — Morphaze",
  description:
    "Morphaze builds browser-first 3D avatar technology on open research. Learn about our mission, technology approach, and team.",
};

const PRINCIPLES = [
  {
    title: "Browser-First",
    description:
      "We believe the most privacy-respecting ML pipeline is one that never leaves your device. Browser-first is not a compromise — it is a deliberate architecture decision that eliminates entire classes of data-handling risk.",
  },
  {
    title: "Open Math",
    description:
      "Our core pipeline is built on FLAME, an open 3D morphable face model published by the Max Planck Institute for Intelligent Systems. We use DECA for monocular face reconstruction. Both are academically published and reproducible.",
  },
  {
    title: "Honest Claims",
    description:
      "We show you the real numbers: 5,023 vertices, 9,976 faces, 512x512 textures, ~10K triangle polygon budget. We do not use marketing superlatives like 'photorealistic' or 'instant' because our output is a structured 3D mesh, not a photograph.",
  },
  {
    title: "Incrementally Better",
    description:
      "We ship what works today and improve it tomorrow. The pipeline is functional end-to-end — capture, reconstruct, edit, export — but we are transparent about current limitations and actively working to improve texture quality, geometry detail, and model variety.",
  },
] as const;

const TECH_STACK = [
  { name: "FLAME", role: "3D morphable face model (MPI-IS)" },
  { name: "DECA", role: "Monocular 3D face reconstruction encoder" },
  { name: "ONNX Runtime Web", role: "Browser-side ML inference (WASM/WebGPU)" },
  { name: "Three.js / R3F", role: "Real-time 3D rendering" },
  { name: "Next.js", role: "Web application framework" },
  { name: "Cloudflare R2", role: "Model and asset storage" },
  { name: "Vercel", role: "Edge deployment and hosting" },
  { name: "Blender (server)", role: "MetaHuman conforming and FBX export" },
] as const;

const TIMELINE = [
  {
    phase: "Now",
    title: "Foundation",
    items: [
      "Single-photo to 3D mesh pipeline",
      "52 ARKit blendshapes",
      "GLB export (browser-side)",
      "6 capture modes",
      "Basic face editing",
    ],
  },
  {
    phase: "Next",
    title: "Quality & Depth",
    items: [
      "Higher-resolution textures (1K, 2K)",
      "Improved geometry detail",
      "Hair and accessory asset catalog expansion",
      "Animation retargeting",
      "Mobile-native SDKs (iOS/Android)",
    ],
  },
  {
    phase: "Later",
    title: "Platform",
    items: [
      "Full-body avatar support",
      "Voice-driven animation",
      "Multi-avatar scenes",
      "Marketplace for user-created assets",
      "On-premise deployment for regulated industries",
    ],
  },
] as const;

export default function AboutPage() {
  return (
    <div className="relative">
      {/* Hero */}
      <section className="relative overflow-hidden py-24 sm:py-32 lg:py-40">
        <div className="hero-glow top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-[family-name:var(--font-manrope)] text-gradient-primary leading-tight">
            About Morphaze
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed">
            We are building open, privacy-first tools for 3D digital identity.
            Your face, your data, your browser.
          </p>
        </div>
      </section>

      {/* Mission */}
      <section className="py-24 sm:py-32">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="glass-card p-8 sm:p-12">
            <h2 className="text-2xl sm:text-3xl font-bold font-[family-name:var(--font-manrope)] text-white mb-6">
              Our Mission
            </h2>
            <p className="text-slate-300 leading-relaxed text-lg">
              Make 3D avatar creation accessible to everyone — without sacrificing privacy,
              requiring expensive hardware, or demanding technical expertise. We believe that
              the best way to handle sensitive biometric data is to never collect it in the
              first place.
            </p>
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Principles */}
      <section className="py-24 sm:py-32">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              What We Believe
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 gap-6">
            {PRINCIPLES.map((p) => (
              <div key={p.title} className="glass-card-hover p-8">
                <h3 className="text-xl font-semibold text-white mb-3 font-[family-name:var(--font-manrope)]">
                  {p.title}
                </h3>
                <p className="text-slate-400 text-sm leading-relaxed">{p.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Tech Stack */}
      <section className="py-24 sm:py-32">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Technology Stack
            </h2>
            <p className="mt-4 text-slate-400 max-w-xl mx-auto">
              Built on published research and production-grade open-source infrastructure.
            </p>
          </div>
          <div className="glass-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th className="text-left p-4 text-slate-400 font-medium">Technology</th>
                    <th className="text-left p-4 text-slate-400 font-medium">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {TECH_STACK.map((tech) => (
                    <tr key={tech.name} className="border-b border-white/[0.04] last:border-0">
                      <td className="p-4 font-medium text-white font-mono text-xs">{tech.name}</td>
                      <td className="p-4 text-slate-400">{tech.role}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Roadmap */}
      <section className="py-24 sm:py-32">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Roadmap
            </h2>
            <p className="mt-4 text-slate-400 max-w-xl mx-auto">
              Where we are and where we are heading.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {TIMELINE.map((phase) => (
              <div key={phase.phase} className="glass-card p-8">
                <div className="badge-primary mb-4">{phase.phase}</div>
                <h3 className="text-xl font-semibold text-white mb-4 font-[family-name:var(--font-manrope)]">
                  {phase.title}
                </h3>
                <ul className="space-y-2.5">
                  {phase.items.map((item) => (
                    <li key={item} className="flex items-start gap-2 text-sm text-slate-400">
                      <span className="w-1 h-1 rounded-full bg-slate-500 mt-2 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Team */}
      <section className="py-24 sm:py-32">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
            Team
          </h2>
          <div className="mt-8 glass-card p-8">
            <p className="text-slate-400 leading-relaxed">
              Morphaze is built by a small team passionate about 3D graphics, machine learning,
              and browser technology. Full team page coming soon. In the meantime, reach out at{" "}
              <a href="mailto:hello@morphaze.com" className="text-accent-primary hover:underline">
                hello@morphaze.com
              </a>
              .
            </p>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 sm:py-32">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
            Want to work with us?
          </h2>
          <p className="mt-4 text-slate-400 text-lg">
            We are always looking for people who care about 3D, ML, and privacy.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
            <a href="/contact" className="btn-primary text-base px-8 py-3">
              Get in Touch
            </a>
            <a href="/studio" className="btn-secondary text-base px-8 py-3">
              Try the Studio
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
