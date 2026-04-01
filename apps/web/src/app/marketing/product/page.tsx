import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Product — Morphaze",
  description:
    "Browser-first avatar creation. FLAME-based 3D face mesh from your photos with 5,023 vertices, 52 ARKit blendshapes, and no server upload required for basic tier.",
};

const STEPS = [
  {
    number: "01",
    title: "Capture",
    description:
      "Take a single photo or use multi-angle capture for higher fidelity. All processing begins in your browser — no upload required for the basic tier.",
    accent: "from-indigo-500 to-cyan-500",
  },
  {
    number: "02",
    title: "Process",
    description:
      "The DECA encoder extracts 3D face parameters. FLAME topology generates a 5,023-vertex mesh with 9,976 faces. ISP-PRM stabilization refines geometry under 5 seconds on modern hardware.",
    accent: "from-cyan-500 to-emerald-500",
  },
  {
    number: "03",
    title: "Customize",
    description:
      "Edit face shape, expression, skin tone, hair, and clothing. Export as GLB for web, with VRM and FBX available on higher tiers requiring server processing.",
    accent: "from-emerald-500 to-amber-500",
  },
] as const;

const CAPTURE_MODES = [
  {
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    ),
    title: "Single Photo",
    description: "Upload one front-facing photo. Fastest path to a 3D mesh — works on any device with a browser.",
  },
  {
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
        <circle cx="12" cy="13" r="3" />
      </svg>
    ),
    title: "Three-Photo",
    description: "Front, left, and right angles. Better ear and jawline geometry. Recommended for higher fidelity.",
  },
  {
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M15 10l4.553-2.276A1 1 0 0 1 21 8.618v6.764a1 1 0 0 1-1.447.894L15 14" />
        <rect x="3" y="6" width="12" height="12" rx="2" />
      </svg>
    ),
    title: "Video Capture",
    description: "Record a short head turn. Extracts multiple keyframes automatically for denser geometry.",
  },
  {
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
      </svg>
    ),
    title: "360 Guided Capture",
    description: "Step-by-step guided rotation with progress ring. Most complete geometry for the face and cranium.",
  },
  {
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="5" y="2" width="14" height="20" rx="2" />
        <circle cx="12" cy="18" r="1" />
        <path d="M12 6v6" />
      </svg>
    ),
    title: "Mobile QR Handoff",
    description: "Start on desktop, scan a QR code, capture on your phone. Photos transfer peer-to-peer via WebRTC.",
  },
  {
    icon: (
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
    title: "Text Description",
    description: "Describe a face in natural language. AI generates initial parameters — useful for fictional characters.",
  },
] as const;

const TECH_SPECS = [
  { label: "Mesh Vertices", value: "5,023" },
  { label: "Mesh Faces", value: "9,976" },
  { label: "ARKit Blendshapes", value: "52" },
  { label: "Texture Resolution", value: "512 x 512" },
  { label: "Polygon Budget (Web)", value: "~10K triangles" },
  { label: "Inference Runtime", value: "ONNX Runtime Web" },
] as const;

const COMPARISONS = [
  {
    feature: "Privacy",
    morphaze: "Photos stay in browser (basic tier). No server round-trip.",
    serverSide: "Photos uploaded to cloud GPU for processing.",
  },
  {
    feature: "Latency",
    morphaze: "Under 5 seconds on modern hardware (M1+, RTX 3060+).",
    serverSide: "5-30 seconds depending on queue and cold starts.",
  },
  {
    feature: "Mesh Quality",
    morphaze: "5,023 vertices, FLAME topology. Good for real-time rendering.",
    serverSide: "Higher vertex counts possible (50K-500K). Better for film/VFX.",
  },
  {
    feature: "Texture Quality",
    morphaze: "512x512 UV map. Adequate for web/game use.",
    serverSide: "Up to 4K textures with GAN upscaling.",
  },
  {
    feature: "Offline Use",
    morphaze: "Works offline after first load (PWA).",
    serverSide: "Requires active internet connection.",
  },
  {
    feature: "Cost",
    morphaze: "Free tier available. No GPU costs for basic pipeline.",
    serverSide: "Typically $0.05-0.50 per generation for GPU compute.",
  },
] as const;

export default function ProductPage() {
  return (
    <div className="relative">
      {/* Hero */}
      <section className="relative overflow-hidden py-24 sm:py-32 lg:py-40">
        <div className="hero-glow top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="badge-primary inline-flex mb-6">Browser-First ML Pipeline</div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-[family-name:var(--font-manrope)] text-gradient-primary leading-tight">
            The Browser-First
            <br />
            Avatar Platform
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Create a 3D face mesh from your photos entirely in the browser. Built on the
            FLAME morphable model with ONNX Runtime Web inference. No plugins, no uploads, no
            waiting.
          </p>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
            <a href="/studio" className="btn-primary text-base px-8 py-3">
              Open Studio
            </a>
            <a href="/developers" className="btn-secondary text-base px-8 py-3">
              Developer Docs
            </a>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="py-24 sm:py-32">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              How It Works
            </h2>
            <p className="mt-4 text-slate-400 max-w-xl mx-auto">
              Three steps from photo to 3D-ready avatar mesh.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-8">
            {STEPS.map((step) => (
              <div key={step.number} className="glass-card-hover p-8">
                <div
                  className={`inline-flex items-center justify-center w-12 h-12 rounded-xl bg-gradient-to-br ${step.accent} mb-6`}
                >
                  <span className="text-white font-bold text-sm">{step.number}</span>
                </div>
                <h3 className="text-xl font-semibold text-white mb-3 font-[family-name:var(--font-manrope)]">
                  {step.title}
                </h3>
                <p className="text-slate-400 leading-relaxed text-sm">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Capture Modes */}
      <section className="py-24 sm:py-32">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Six Ways to Capture
            </h2>
            <p className="mt-4 text-slate-400 max-w-xl mx-auto">
              Choose the input method that fits your workflow. Each mode feeds into the same FLAME reconstruction pipeline.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {CAPTURE_MODES.map((mode) => (
              <div key={mode.title} className="glass-card-hover p-6">
                <div className="text-accent-secondary mb-4">{mode.icon}</div>
                <h3 className="text-lg font-semibold text-white mb-2 font-[family-name:var(--font-manrope)]">
                  {mode.title}
                </h3>
                <p className="text-slate-400 text-sm leading-relaxed">{mode.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Technology */}
      <section className="py-24 sm:py-32">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Under the Hood
            </h2>
            <p className="mt-4 text-slate-400 max-w-xl mx-auto">
              Open math, published research, and verifiable numbers.
            </p>
          </div>

          <div className="glass-card p-8 sm:p-12 mb-12">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
              {TECH_SPECS.map((spec) => (
                <div key={spec.label}>
                  <p className="text-2xl sm:text-3xl font-bold text-gradient-accent font-[family-name:var(--font-manrope)]">
                    {spec.value}
                  </p>
                  <p className="text-sm text-slate-400 mt-1">{spec.label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            <div className="glass-card p-8">
              <h3 className="text-xl font-semibold text-white mb-4 font-[family-name:var(--font-manrope)]">
                FLAME Morphable Model
              </h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                FLAME (Faces Learned with an Articulated Model and Expressions) is an open,
                academically published 3D face model from the Max Planck Institute. It provides a
                low-dimensional parameterization of face shape, expression, and jaw pose. Morphaze
                uses the FLAME topology directly — 5,023 vertices, 9,976 faces — for consistent,
                animation-ready geometry.
              </p>
            </div>
            <div className="glass-card p-8">
              <h3 className="text-xl font-semibold text-white mb-4 font-[family-name:var(--font-manrope)]">
                DECA Encoder
              </h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                DECA (Detailed Expression Capture and Animation) regresses FLAME parameters from a
                single 2D image. We export the encoder to ONNX format and run it entirely in the
                browser via ONNX Runtime Web with WebAssembly or WebGPU backends. No server
                round-trip for the basic pipeline.
              </p>
            </div>
            <div className="glass-card p-8">
              <h3 className="text-xl font-semibold text-white mb-4 font-[family-name:var(--font-manrope)]">
                ISP-PRM Stabilization
              </h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Our Iterative Shape-Parameter Refinement Module corrects for lighting variance and
                camera distortion across capture modes. It iteratively adjusts FLAME shape parameters
                to produce a stable, consistent mesh regardless of input conditions.
              </p>
            </div>
            <div className="glass-card p-8">
              <h3 className="text-xl font-semibold text-white mb-4 font-[family-name:var(--font-manrope)]">
                Browser-Side Inference
              </h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                All ML models run via ONNX Runtime Web. On supported hardware, WebGPU acceleration
                enables near-native inference speed. On older devices, the WASM backend provides
                broad compatibility. Models are cached via Service Worker after first load.
              </p>
            </div>
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Honest Comparison */}
      <section className="py-24 sm:py-32">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Browser vs. Server: An Honest Comparison
            </h2>
            <p className="mt-4 text-slate-400 max-w-xl mx-auto">
              Browser-first has real advantages — and real tradeoffs. Here is what to expect.
            </p>
          </div>
          <div className="glass-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06]">
                    <th className="text-left p-4 text-slate-400 font-medium">Feature</th>
                    <th className="text-left p-4 text-accent-primary font-medium">Morphaze (Browser)</th>
                    <th className="text-left p-4 text-slate-400 font-medium">Server-Side Alternative</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARISONS.map((row) => (
                    <tr key={row.feature} className="border-b border-white/[0.04] last:border-0">
                      <td className="p-4 font-medium text-white">{row.feature}</td>
                      <td className="p-4 text-slate-300">{row.morphaze}</td>
                      <td className="p-4 text-slate-400">{row.serverSide}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-24 sm:py-32">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
            Ready to try it?
          </h2>
          <p className="mt-4 text-slate-400 text-lg">
            No sign-up required for the free tier. Open the studio and create your first avatar in under a minute.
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
