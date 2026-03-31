import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Studio — Morphaze",
  description:
    "Preview the Morphaze avatar studio: capture modes, face editing, expression presets, and multi-format export — all in the browser.",
};

const EDITOR_FEATURES = [
  {
    title: "Face Shape Editing",
    description:
      "Adjust FLAME shape parameters directly: jaw width, cheekbone height, nose bridge, forehead slope. Each slider maps to real morphable model coefficients.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="12" cy="8" r="5" />
        <path d="M20 21a8 8 0 0 0-16 0" />
      </svg>
    ),
  },
  {
    title: "Expression Presets",
    description:
      "52 ARKit-compatible blendshapes. Choose from presets (smile, frown, surprise) or dial individual blendshape weights for custom expressions.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="12" cy="12" r="10" />
        <path d="M8 14s1.5 2 4 2 4-2 4-2" />
        <line x1="9" y1="9" x2="9.01" y2="9" strokeWidth="2" />
        <line x1="15" y1="9" x2="15.01" y2="9" strokeWidth="2" />
      </svg>
    ),
  },
  {
    title: "Skin & Texture",
    description:
      "Skin tone slider, 512x512 UV texture projection, and procedural detail layers. All texture work happens on a canvas element — no server needed.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
      </svg>
    ),
  },
  {
    title: "Hair & Accessories",
    description:
      "Select from an asset catalog of hair styles, facial hair, and head accessories. Each asset is a pre-optimized GLB under 50K polygons.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    ),
  },
  {
    title: "Camera Controls",
    description:
      "Orbit, zoom, and pan the 3D viewport. Switch between preset angles (front, 3/4, profile) or enter free orbit. Built on Three.js / React Three Fiber.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    ),
  },
  {
    title: "Real-Time Preview",
    description:
      "All edits update the 3D viewport in real time. WebGL rendering at 60fps on modern hardware. Lighting environment adjustable between studio and outdoor.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
      </svg>
    ),
  },
] as const;

const CAPTURE_MODES_SHOWCASE = [
  { name: "Single Photo", status: "Available", tier: "Free" },
  { name: "Three-Photo", status: "Available", tier: "Free" },
  { name: "Live Camera", status: "Available", tier: "Free" },
  { name: "Video Capture", status: "Available", tier: "Free" },
  { name: "360 Guided Capture", status: "Available", tier: "Pro" },
  { name: "Mobile QR Handoff", status: "Available", tier: "Pro" },
  { name: "Text Description", status: "Available", tier: "Pro" },
] as const;

const EXPORT_FORMATS = [
  {
    format: "GLB",
    description: "Draco-compressed, Y-Up, web-ready. Under 2MB typical.",
    available: "Browser export — no server required.",
    tier: "Free",
  },
  {
    format: "VRM",
    description: "VRM 1.0 compatible. Includes blendshape mapping for VTubing platforms.",
    available: "Requires server-side processing.",
    tier: "Pro",
  },
  {
    format: "FBX",
    description: "For Unreal Engine, Unity, Blender. Includes skeleton and blendshapes.",
    available: "Requires server-side processing.",
    tier: "Pro",
  },
  {
    format: "MetaHuman DNA",
    description: "Export FLAME parameters mapped to MetaHuman Creator topology.",
    available: "Requires server-side Blender worker.",
    tier: "Enterprise",
  },
] as const;

function TierBadge({ tier }: { tier: string }) {
  const colors: Record<string, string> = {
    Free: "text-emerald-300 bg-emerald-500/15 border-emerald-500/20",
    Pro: "text-indigo-300 bg-indigo-500/15 border-indigo-500/20",
    Enterprise: "text-amber-300 bg-amber-500/15 border-amber-500/20",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${colors[tier] ?? colors.Free}`}
    >
      {tier}
    </span>
  );
}

export default function StudioPage() {
  return (
    <div className="relative">
      {/* Hero */}
      <section className="relative overflow-hidden py-24 sm:py-32 lg:py-40">
        <div className="hero-glow top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="badge-primary inline-flex mb-6">Avatar Studio</div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-[family-name:var(--font-manrope)] text-gradient-primary leading-tight">
            Your Face, Your Avatar,
            <br />
            Your Browser
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed">
            A complete avatar creation studio running entirely in the browser. Capture, edit, and
            export — no installations, no uploads for the basic pipeline.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <a href="/studio" className="btn-primary text-base px-8 py-3">
              Open Studio
            </a>
            <a href="/product" className="btn-secondary text-base px-8 py-3">
              How It Works
            </a>
          </div>
        </div>
      </section>

      {/* Studio Preview */}
      <section className="py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="glass-card p-2 sm:p-3">
            <div className="rounded-xl bg-slate-900/80 border border-white/[0.04] aspect-video flex items-center justify-center">
              <div className="text-center">
                <div className="w-20 h-20 rounded-2xl bg-accent-primary/20 flex items-center justify-center mx-auto mb-4">
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-accent-primary">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                </div>
                <p className="text-slate-400 text-sm">Studio Interface Preview</p>
                <p className="text-slate-500 text-xs mt-1">Open the studio to experience the full editor</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capture Modes */}
      <section className="py-24 sm:py-32">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Capture Modes
            </h2>
            <p className="mt-4 text-slate-400 max-w-xl mx-auto">
              Multiple input methods, each optimized for different use cases and device capabilities.
            </p>
          </div>
          <div className="glass-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th className="text-left p-4 text-slate-400 font-medium">Mode</th>
                    <th className="text-left p-4 text-slate-400 font-medium">Status</th>
                    <th className="text-left p-4 text-slate-400 font-medium">Tier</th>
                  </tr>
                </thead>
                <tbody>
                  {CAPTURE_MODES_SHOWCASE.map((mode) => (
                    <tr key={mode.name} className="border-b border-white/[0.04] last:border-0">
                      <td className="p-4 font-medium text-white">{mode.name}</td>
                      <td className="p-4">
                        <span className="inline-flex items-center gap-1.5 text-emerald-400">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          {mode.status}
                        </span>
                      </td>
                      <td className="p-4">
                        <TierBadge tier={mode.tier} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Editor Capabilities */}
      <section className="py-24 sm:py-32">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Editor Capabilities
            </h2>
            <p className="mt-4 text-slate-400 max-w-xl mx-auto">
              Procedural face editing backed by FLAME parameters. Every slider maps to real geometry.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {EDITOR_FEATURES.map((feature) => (
              <div key={feature.title} className="glass-card-hover p-6">
                <div className="w-10 h-10 rounded-lg bg-accent-primary/15 flex items-center justify-center text-accent-primary mb-4">
                  {feature.icon}
                </div>
                <h3 className="text-lg font-semibold text-white mb-2 font-[family-name:var(--font-manrope)]">
                  {feature.title}
                </h3>
                <p className="text-slate-400 text-sm leading-relaxed">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Export Formats */}
      <section className="py-24 sm:py-32">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Export Formats
            </h2>
            <p className="mt-4 text-slate-400 max-w-xl mx-auto">
              GLB export runs entirely in the browser. VRM, FBX, and MetaHuman DNA require server-side processing on higher tiers.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 gap-6">
            {EXPORT_FORMATS.map((fmt) => (
              <div key={fmt.format} className="glass-card-hover p-6">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xl font-bold text-white font-[family-name:var(--font-manrope)]">
                    .{fmt.format.toLowerCase()}
                  </h3>
                  <TierBadge tier={fmt.tier} />
                </div>
                <p className="text-slate-300 text-sm mb-2">{fmt.description}</p>
                <p className="text-slate-500 text-xs">{fmt.available}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 sm:py-32">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
            Start Creating
          </h2>
          <p className="mt-4 text-slate-400 text-lg">
            No download, no sign-up. Open the studio and create your first 3D avatar now.
          </p>
          <div className="mt-8">
            <a href="/studio" className="btn-primary text-base px-10 py-3.5">
              Open Studio
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
