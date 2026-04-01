"use client";

import { useState } from "react";

// Note: metadata must be in a separate layout.tsx or generated via generateMetadata
// in a server component. This page is "use client" for the FAQ accordion.

const PLANS = [
  {
    name: "Free",
    price: "$0",
    period: "forever",
    description: "For individuals exploring 3D avatar creation.",
    features: [
      { text: "Single photo capture", included: true },
      { text: "Three-photo capture", included: true },
      { text: "Live camera capture", included: true },
      { text: "Video capture", included: true },
      { text: "GLB export (browser-side)", included: true },
      { text: "52 ARKit blendshapes", included: true },
      { text: "Basic face editing", included: true },
      { text: "512 x 512 texture", included: true },
      { text: "50 API calls/month", included: true },
      { text: "360 guided capture", included: false },
      { text: "Mobile QR handoff", included: false },
      { text: "VRM / FBX export", included: false },
      { text: "Batch processing", included: false },
      { text: "Custom branding", included: false },
    ],
    cta: "Get Started Free",
    href: "/get-started",
    highlighted: false,
  },
  {
    name: "Pro",
    price: "$800",
    period: "/month",
    description: "For studios and developers shipping avatar features.",
    features: [
      { text: "Everything in Free", included: true },
      { text: "360 guided capture", included: true },
      { text: "Mobile QR handoff", included: true },
      { text: "Text description capture", included: true },
      { text: "VRM export (server-side)", included: true },
      { text: "FBX export (server-side)", included: true },
      { text: "10,000 API calls/month", included: true },
      { text: "Batch processing (up to 10)", included: true },
      { text: "Webhook notifications", included: true },
      { text: "Email support", included: true },
      { text: "MetaHuman DNA export", included: false },
      { text: "White-label embed", included: false },
      { text: "SLA guarantee", included: false },
      { text: "Dedicated support", included: false },
    ],
    cta: "Start Pro Trial",
    href: "/get-started?plan=pro",
    highlighted: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    period: "",
    description: "For organizations needing full control and SLAs.",
    features: [
      { text: "Everything in Pro", included: true },
      { text: "Unlimited API calls", included: true },
      { text: "MetaHuman DNA export", included: true },
      { text: "Batch processing (up to 50)", included: true },
      { text: "White-label embed", included: true },
      { text: "Custom domain", included: true },
      { text: "SLA guarantee (99.9%)", included: true },
      { text: "Dedicated support engineer", included: true },
      { text: "Custom integrations", included: true },
      { text: "On-premise deployment option", included: true },
      { text: "Priority feature requests", included: true },
      { text: "Security review & SOC 2", included: true },
    ],
    cta: "Contact Sales",
    href: "/enterprise",
    highlighted: false,
  },
] as const;

const FAQS = [
  {
    question: "What counts as an API call?",
    answer:
      "Each call to create a new avatar (POST /api/v1/avatars) counts as one API call. Export requests, status checks, and blendshape queries do not count toward your quota.",
  },
  {
    question: "What happens if I exceed my monthly limit?",
    answer:
      "On the Free tier, additional calls return a 429 error. On Pro, overage is billed at $0.10 per additional call. Enterprise plans have custom overage terms.",
  },
  {
    question: "Can I try Pro features before committing?",
    answer:
      "Yes. Pro includes a 14-day free trial. No credit card required to start. You can downgrade to Free at any time.",
  },
  {
    question: "Do I need a server for the Free tier?",
    answer:
      "No. The Free tier runs entirely in the browser. GLB export happens client-side. You only need server infrastructure if you want VRM/FBX export or batch processing (Pro tier).",
  },
  {
    question: "What export formats are included in each tier?",
    answer:
      "Free: GLB only (browser export). Pro: GLB + VRM + FBX (VRM and FBX require server processing). Enterprise: all of the above plus MetaHuman DNA export.",
  },
  {
    question: "Is there a discount for annual billing?",
    answer:
      "Yes. Annual Pro is $640/month (billed annually), saving 20%. Contact sales for Enterprise annual pricing.",
  },
  {
    question: "What does the 512 x 512 texture limitation mean?",
    answer:
      "The face UV texture is generated at 512 x 512 pixels. This is adequate for real-time web and game rendering. Higher resolution textures (up to 2K) are on our roadmap for Pro tiers.",
  },
] as const;

export default function PricingPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  return (
    <div className="relative">
      {/* Hero */}
      <section className="relative overflow-hidden py-24 sm:py-32">
        <div className="hero-glow top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-[family-name:var(--font-manrope)] text-gradient-primary leading-tight">
            Simple, Honest Pricing
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-slate-400 max-w-2xl mx-auto leading-relaxed">
            Start free. Scale with your needs. No hidden fees.
          </p>
        </div>
      </section>

      {/* Plans */}
      <section className="pb-24 sm:pb-32">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-3 gap-6 lg:gap-8">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`glass-card p-8 flex flex-col ${
                  plan.highlighted
                    ? "ring-2 ring-accent-primary/60 relative"
                    : ""
                }`}
              >
                {plan.highlighted && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="badge-primary text-xs px-3 py-1">Most Popular</span>
                  </div>
                )}
                <h3 className="text-xl font-bold text-white font-[family-name:var(--font-manrope)]">
                  {plan.name}
                </h3>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-4xl font-bold text-white font-[family-name:var(--font-manrope)]">
                    {plan.price}
                  </span>
                  <span className="text-slate-400 text-sm">{plan.period}</span>
                </div>
                <p className="mt-2 text-sm text-slate-400">{plan.description}</p>

                <ul className="mt-8 space-y-3 flex-1">
                  {plan.features.map((f) => (
                    <li key={f.text} className="flex items-start gap-2.5 text-sm">
                      {f.included ? (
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
                      ) : (
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          className="text-slate-600 shrink-0 mt-0.5"
                        >
                          <line x1="18" y1="6" x2="6" y2="18" />
                          <line x1="6" y1="6" x2="18" y2="18" />
                        </svg>
                      )}
                      <span className={f.included ? "text-slate-300" : "text-slate-600"}>
                        {f.text}
                      </span>
                    </li>
                  ))}
                </ul>

                <a
                  href={plan.href}
                  className={`mt-8 text-center py-3 rounded-xl text-sm font-medium transition-all ${
                    plan.highlighted
                      ? "btn-primary w-full"
                      : "btn-secondary w-full"
                  }`}
                >
                  {plan.cta}
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      <hr className="section-divider" />

      {/* FAQ */}
      <section className="py-24 sm:py-32">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
              Frequently Asked Questions
            </h2>
          </div>
          <div className="space-y-3">
            {FAQS.map((faq, i) => (
              <div key={i} className="glass-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="w-full text-left p-5 flex items-center justify-between gap-4"
                  aria-expanded={openFaq === i}
                >
                  <span className="text-sm font-medium text-white">{faq.question}</span>
                  <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className={`text-slate-400 shrink-0 transition-transform ${
                      openFaq === i ? "rotate-180" : ""
                    }`}
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
                {openFaq === i && (
                  <div className="px-5 pb-5 pt-0">
                    <p className="text-sm text-slate-400 leading-relaxed">{faq.answer}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Enterprise CTA */}
      <section className="py-24 sm:py-32">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-bold font-[family-name:var(--font-manrope)] text-white">
            Need a custom plan?
          </h2>
          <p className="mt-4 text-slate-400 text-lg">
            Enterprise plans include dedicated support, custom SLAs, and on-premise deployment options.
          </p>
          <div className="mt-8">
            <a href="/enterprise" className="btn-primary text-base px-10 py-3.5">
              Contact Sales
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
