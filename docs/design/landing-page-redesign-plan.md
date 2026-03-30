# Landing Page Redesign Plan

**Swarm**: Morphaze Creative Excellence
**Status**: Ready for Implementation
**Priority**: P0 — First impression surface

---

## 1. Section Architecture

The landing page follows a single-scroll narrative that converts two distinct audiences (creators and developers) through progressive revelation.

```
┌─────────────────────────────────┐
│  Hero                           │  viewport height, dark cinematic
├─────────────────────────────────┤
│  Features Grid                  │  6 cards, staggered entrance
├─────────────────────────────────┤
│  How It Works                   │  3-step visual flow
├─────────────────────────────────┤
│  Technical Proof                │  Architecture + benchmarks
├─────────────────────────────────┤
│  Pricing                        │  3 tiers, center-highlighted
├─────────────────────────────────┤
│  Developer CTA                  │  Code snippet + SDK badges
├─────────────────────────────────┤
│  Social Proof                   │  Avatar gallery + testimonials
├─────────────────────────────────┤
│  FAQ                            │  Accordion, 8-10 questions
├─────────────────────────────────┤
│  Footer                         │  Links, newsletter, socials
└─────────────────────────────────┘
```

### Scroll Behavior

- Each section registers with an `IntersectionObserver` (threshold: 0.2) to trigger entrance animations.
- URL hash updates on section change via `history.replaceState` for deep-linking.
- Smooth scroll navigation from the sticky header.

---

## 2. Component Structure

**File**: `apps/web/src/app/page.tsx` (root landing)

```
LandingPage
├── StickyNav
├── HeroSection
├── FeaturesGrid
├── HowItWorks
├── TechnicalProof
├── PricingSection
├── DeveloperCTA
├── SocialProof
├── FAQSection
└── Footer
```

**New files to create**:

| Component | Path |
|---|---|
| `LandingPage` | `apps/web/src/components/landing/LandingPage.tsx` |
| `StickyNav` | `apps/web/src/components/landing/StickyNav.tsx` |
| `HeroSection` | `apps/web/src/components/landing/HeroSection.tsx` |
| `FeaturesGrid` | `apps/web/src/components/landing/FeaturesGrid.tsx` |
| `HowItWorks` | `apps/web/src/components/landing/HowItWorks.tsx` |
| `TechnicalProof` | `apps/web/src/components/landing/TechnicalProof.tsx` |
| `PricingSection` | `apps/web/src/components/landing/PricingSection.tsx` |
| `DeveloperCTA` | `apps/web/src/components/landing/DeveloperCTA.tsx` |
| `SocialProof` | `apps/web/src/components/landing/SocialProof.tsx` |
| `FAQSection` | `apps/web/src/components/landing/FAQSection.tsx` |
| `LandingFooter` | `apps/web/src/components/landing/LandingFooter.tsx` |
| `useScrollSpy` | `apps/web/src/components/landing/hooks/useScrollSpy.ts` |
| `useSectionReveal` | `apps/web/src/components/landing/hooks/useSectionReveal.ts` |

---

## 3. Hero Section

### Messaging

- **Headline**: "The Future of Digital Identity"
- **Subheadline**: "Browser-native, MetaHuman-grade avatars. From a single photo to a photorealistic 3D identity in under 60 seconds."
- **Dual CTAs**:
  - Primary: "Create Your Avatar" → `/capture` (creator path)
  - Secondary: "Explore the SDK" → `/docs` (developer path)

### Layout

```tsx
<section id="hero" className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[#0A0E17]">
  {/* Background: Animated gradient mesh */}
  <div className="absolute inset-0 bg-gradient-radial from-indigo-900/20 via-transparent to-transparent" />

  {/* Floating 3D avatar preview — WebGL canvas, slowly rotating */}
  <div className="absolute right-[10%] top-1/2 -translate-y-1/2 w-[500px] h-[600px] hidden lg:block">
    <HeroAvatarPreview />
  </div>

  {/* Content */}
  <div className="relative z-10 max-w-3xl px-6 text-center lg:text-left lg:ml-[8%]">
    <h1 className="text-5xl md:text-7xl font-bold font-[Manrope] tracking-tight text-white leading-[1.1]">
      The Future of<br />
      <span className="bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">
        Digital Identity
      </span>
    </h1>
    <p className="mt-6 text-lg md:text-xl text-slate-400 max-w-xl leading-relaxed">
      Browser-native, MetaHuman-grade avatars. From a single photo to a
      photorealistic 3D identity in under 60 seconds.
    </p>
    <div className="mt-10 flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
      <a href="/capture" className="px-8 py-4 rounded-xl bg-gradient-to-r from-indigo-500 to-cyan-500 text-white font-semibold text-lg shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/40 transition-all duration-300 hover:scale-[1.02]">
        Create Your Avatar
      </a>
      <a href="/docs" className="px-8 py-4 rounded-xl border border-slate-700 text-slate-300 font-semibold text-lg hover:bg-white/5 hover:border-slate-500 transition-all duration-300">
        Explore the SDK
      </a>
    </div>
  </div>

  {/* Scroll indicator */}
  <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce">
    <ChevronDown className="w-6 h-6 text-slate-500" />
  </div>
</section>
```

### Hero Animation Spec

| Element | Animation | Duration | Delay | Easing |
|---|---|---|---|---|
| Background gradient | Slow radial pulse | 8s loop | 0ms | `ease-in-out` |
| Headline | Fade up + slide | 600ms | 200ms | `cubic-bezier(0.16, 1, 0.3, 1)` |
| Subheadline | Fade up + slide | 600ms | 400ms | same |
| Primary CTA | Fade up + scale from 0.95 | 500ms | 600ms | same |
| Secondary CTA | Fade up + scale from 0.95 | 500ms | 700ms | same |
| 3D Avatar | Fade in + rotate from -15deg | 1200ms | 300ms | spring(300, 30) |
| Scroll indicator | Bounce loop | 2s | 1500ms | `ease-in-out` |

### HeroAvatarPreview Component

- Renders a pre-built GLB avatar in a `<Canvas>` (react-three-fiber).
- Slow Y-axis rotation: `useFrame((_, dt) => ref.current.rotation.y += dt * 0.15)`.
- Rim lighting: point light at `[2, 2, -2]` with indigo tint, fill light with cyan tint.
- Post-processing: subtle bloom (luminanceThreshold: 0.8, intensity: 0.3).

---

## 4. Features Grid

### 6 Feature Cards

| # | Title | Icon | Description |
|---|---|---|---|
| 1 | Browser-Native | `Globe` (lucide) | "No plugins, no downloads. Runs entirely in-browser with WebGL 2.0 and WebGPU acceleration." |
| 2 | Photorealistic | `Sparkles` | "MetaHuman-grade rendering with PBR materials, subsurface scattering, and strand-based hair." |
| 3 | 52 Blendshapes | `SmilePlus` | "ARKit-compatible facial tracking with 52 expression blendshapes for real-time animation." |
| 4 | Multi-Format Export | `Download` | "Export to GLB, FBX, USD, or VRM. Ready for Unity, Unreal, web, or any 3D pipeline." |
| 5 | Developer SDK | `Code2` | "TypeScript-first SDK with React components, REST API, webhooks, and embed widgets." |
| 6 | Privacy-First | `Shield` | "On-device processing. Photos are never stored. GDPR and CCPA compliant by design." |

### Card Component

```tsx
// apps/web/src/components/landing/FeatureCard.tsx
interface FeatureCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  index: number; // for stagger
}

<div
  className={cn(
    "group relative p-6 rounded-2xl",
    "bg-white/[0.03] border border-white/[0.06]",
    "backdrop-blur-sm",
    "hover:bg-white/[0.06] hover:border-indigo-500/30",
    "transition-all duration-300"
  )}
  style={{ animationDelay: `${index * 100}ms` }}
>
  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500/20 to-cyan-500/20 flex items-center justify-center mb-4 group-hover:from-indigo-500/30 group-hover:to-cyan-500/30 transition-colors duration-300">
    {icon} {/* className="w-6 h-6 text-indigo-400" */}
  </div>
  <h3 className="text-lg font-semibold text-white font-[Manrope]">{title}</h3>
  <p className="mt-2 text-sm text-slate-400 leading-relaxed">{description}</p>
</div>
```

### Grid Layout

```tsx
<section id="features" className="py-24 px-6 bg-[#0A0E17]">
  <div className="max-w-6xl mx-auto">
    <SectionHeader
      label="CAPABILITIES"
      title="Everything you need for digital identity"
      subtitle="Production-ready avatar technology, from capture to deployment."
    />
    <div className="mt-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {features.map((f, i) => <FeatureCard key={f.title} {...f} index={i} />)}
    </div>
  </div>
</section>
```

### Animation

- Cards use `useSectionReveal` — fade up from `translateY(24px)` with `opacity: 0`.
- Stagger: 100ms between each card.
- Duration: 500ms per card.
- Easing: `cubic-bezier(0.16, 1, 0.3, 1)`.

---

## 5. How It Works

### 3-Step Flow

| Step | Label | Subtitle | Visual |
|---|---|---|---|
| 1 | **Capture** | "Take a photo or upload an image" | Camera viewfinder illustration with face oval |
| 2 | **Process** | "AI extracts 300+ facial parameters in seconds" | Neural network node visualization, animated connections |
| 3 | **Customize** | "Fine-tune every detail in the 3D editor" | Mini editor screenshot with slider overlays |

### Layout

```tsx
<section id="how-it-works" className="py-24 px-6 bg-gradient-to-b from-[#0A0E17] to-[#0D1220]">
  <div className="max-w-5xl mx-auto">
    <SectionHeader
      label="HOW IT WORKS"
      title="Three steps to your digital identity"
    />
    <div className="mt-20 flex flex-col lg:flex-row items-start gap-8 lg:gap-0">
      {steps.map((step, i) => (
        <React.Fragment key={step.label}>
          <StepCard step={i + 1} {...step} />
          {i < 2 && (
            <div className="hidden lg:flex items-center px-4 pt-12">
              <ArrowRight className="w-8 h-8 text-indigo-500/40" />
            </div>
          )}
        </React.Fragment>
      ))}
    </div>
  </div>
</section>
```

### StepCard Component

```tsx
<div className="flex-1 text-center">
  <div className="relative w-48 h-48 mx-auto mb-8 rounded-2xl bg-white/[0.03] border border-white/[0.06] overflow-hidden">
    {/* Step illustration rendered here */}
    <StepIllustration step={step} />
  </div>
  <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-indigo-500/20 text-indigo-400 font-bold font-[Manrope] text-sm mb-4">
    {step}
  </div>
  <h3 className="text-xl font-semibold text-white font-[Manrope]">{label}</h3>
  <p className="mt-2 text-sm text-slate-400 max-w-xs mx-auto">{subtitle}</p>
</div>
```

### Connecting Line Animation

- On desktop, a horizontal SVG line connects the 3 steps.
- The line draws itself (stroke-dashoffset animation) as the section enters viewport.
- Each step node pulses briefly when the line reaches it.
- Duration: 1500ms total for the line draw, each step fades in when reached.

---

## 6. Technical Proof Section

### Purpose

Establish credibility with technical decision-makers and developers.

### Content Blocks

**Architecture Diagram** (left side):
- Simplified flow: `Photo Input → FLAME Model → Neural Renderer → 3D Mesh + Textures`
- Rendered as an SVG/CSS diagram, not an image, so it animates.
- Nodes fade in sequentially (200ms stagger).
- Connection lines draw with stroke-dashoffset.

**Benchmark Stats** (right side, 4 stat cards):

| Stat | Value | Label |
|---|---|---|
| Processing Time | < 45s | "Photo to avatar" |
| Blendshapes | 52 | "ARKit compatible" |
| Texture Resolution | 4K | "PBR materials" |
| Model Accuracy | 98.2% | "Landmark precision" |

### StatCard Component

```tsx
<div className="p-5 rounded-xl bg-white/[0.03] border border-white/[0.06] text-center">
  <div className="text-3xl font-bold font-[Manrope] bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">
    {value}
  </div>
  <div className="mt-1 text-xs uppercase tracking-widest text-slate-500 font-medium">
    {label}
  </div>
</div>
```

### Animation

- Stats use a counting animation (CountUp from 0 to target over 1200ms, eased).
- Triggered on scroll into view (once).
- Use `useCountUp` hook with `requestAnimationFrame`.

---

## 7. Pricing Section

### 3 Tiers

| | Free | Pro | Enterprise |
|---|---|---|---|
| Price | $0/mo | $29/mo | Custom |
| Avatars | 3/month | Unlimited | Unlimited |
| Export Formats | GLB only | GLB, FBX, USD, VRM | All + custom |
| Resolution | 1K textures | 4K textures | 8K textures |
| API Access | 100 calls/mo | 10,000 calls/mo | Unlimited |
| SDK | Embed widget | Full SDK | Full SDK + SLA |
| Support | Community | Email | Dedicated |
| Custom Branding | No | Yes | Yes |
| SLA | No | No | 99.9% |
| Highlight | | **Most Popular** | |

### Layout

```tsx
<section id="pricing" className="py-24 px-6 bg-[#0A0E17]">
  <div className="max-w-5xl mx-auto">
    <SectionHeader
      label="PRICING"
      title="Start free, scale as you grow"
      subtitle="No credit card required. Upgrade when you're ready."
    />
    <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
      <PricingCard tier="free" />
      <PricingCard tier="pro" highlighted />  {/* scale-[1.03], ring-2 ring-indigo-500 */}
      <PricingCard tier="enterprise" />
    </div>
  </div>
</section>
```

### PricingCard Highlighted State

```tsx
// The "Pro" card gets visual emphasis
className={cn(
  "relative p-8 rounded-2xl border",
  highlighted
    ? "bg-gradient-to-b from-indigo-500/10 to-transparent border-indigo-500/40 ring-1 ring-indigo-500/20 scale-[1.03]"
    : "bg-white/[0.03] border-white/[0.06]"
)}
// "Most Popular" badge
{highlighted && (
  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-indigo-500 text-white text-xs font-semibold uppercase tracking-wider">
    Most Popular
  </div>
)}
```

---

## 8. Developer CTA Section

### Content

- Headline: "Ship avatar experiences in minutes, not months"
- Live code snippet showing SDK usage
- SDK badges: npm version, bundle size, TypeScript, MIT license
- CTA: "Read the Docs" → `/docs`

### Code Snippet

```tsx
<div className="rounded-xl bg-[#0D1117] border border-white/[0.06] overflow-hidden font-mono text-sm">
  <div className="flex items-center gap-2 px-4 py-3 border-b border-white/[0.06]">
    <div className="w-3 h-3 rounded-full bg-red-500/60" />
    <div className="w-3 h-3 rounded-full bg-yellow-500/60" />
    <div className="w-3 h-3 rounded-full bg-green-500/60" />
    <span className="ml-2 text-xs text-slate-500">app.tsx</span>
  </div>
  <pre className="p-4 text-slate-300 overflow-x-auto">
    <code>{codeExample}</code>
  </pre>
</div>
```

**Code example content**:
```ts
import { MorphazeAvatar } from '@morphaze/react';

export function Profile({ userId }) {
  return (
    <MorphazeAvatar
      userId={userId}
      style="photorealistic"
      animation="idle"
      className="w-64 h-64 rounded-full"
    />
  );
}
```

### Code Animation

- Lines type in sequentially (typewriter effect), 30ms per character.
- Syntax highlighting via static CSS classes (no runtime parser needed):
  - Keywords (`import`, `export`, `function`, `return`): `text-indigo-400`
  - Strings: `text-cyan-300`
  - Components/types: `text-yellow-300`
  - Props: `text-slate-300`
  - Values: `text-green-300`

### SDK Badges Row

```tsx
<div className="flex flex-wrap gap-3 mt-6">
  <Badge icon={<Package />} label="npm" value="@morphaze/sdk" />
  <Badge icon={<Zap />} label="Size" value="< 12KB gzip" />
  <Badge icon={<FileCode />} label="Types" value="TypeScript" />
  <Badge icon={<Scale />} label="License" value="MIT" />
</div>
```

Badge component: `px-3 py-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] text-xs text-slate-400 flex items-center gap-2`.

---

## 9. Social Proof Section

### Avatar Gallery

- Horizontal scroll of 8-12 avatar thumbnails rendered as circular previews.
- Each is a 120x120 `<Canvas>` with a pre-rendered avatar GLB.
- On hover: scale to 1.1, show name tooltip.
- Auto-scroll animation: slow translate-x loop (CSS `@keyframes marquee`).

```tsx
<div className="overflow-hidden py-8">
  <div className="flex gap-6 animate-marquee">
    {avatars.concat(avatars).map((a, i) => (
      <AvatarThumbnail key={i} {...a} />
    ))}
  </div>
</div>
```

**CSS keyframe**:
```css
@keyframes marquee {
  0% { transform: translateX(0); }
  100% { transform: translateX(-50%); }
}
.animate-marquee {
  animation: marquee 30s linear infinite;
}
```

### Testimonials

- 3 testimonial cards in a row.
- Each card: quote text, author name, role, company logo placeholder.
- Glassmorphic card style matching the feature cards.
- Placeholder text until real testimonials are collected.

---

## 10. FAQ Section

### Questions (Accordion)

1. **How does Morphaze create avatars from a single photo?**
   "We use FLAME parametric face models combined with neural texture synthesis to reconstruct a full 3D head from a single 2D image. The process extracts 300+ facial shape parameters and generates PBR-quality textures."

2. **Is the avatar creation process private?**
   "Yes. All processing happens in your browser using WebGL and WebAssembly. Your photos are never uploaded to our servers. The generated avatar data stays entirely on your device."

3. **What export formats are supported?**
   "Free accounts can export GLB. Pro and Enterprise accounts can export GLB, FBX, USD, and VRM formats, compatible with Unity, Unreal Engine, and any standard 3D pipeline."

4. **Can I use Morphaze avatars commercially?**
   "Yes. All avatars you create are yours. Pro and Enterprise plans include a commercial license for unlimited use in games, apps, films, and marketing materials."

5. **How accurate are the avatars?**
   "Our pipeline achieves 98.2% landmark accuracy compared to ground truth. The FLAME model provides anatomically correct mesh topology suitable for animation and blendshape-driven facial tracking."

6. **Does the SDK work with React/Next.js/Vue?**
   "The core SDK is framework-agnostic JavaScript. We provide first-party React components via `@morphaze/react`. Community-maintained Vue and Svelte wrappers are also available. Next.js (App Router and Pages Router) is fully supported."

7. **What are the browser requirements?**
   "Morphaze requires WebGL 2.0, supported by Chrome 56+, Firefox 51+, Safari 15+, and Edge 79+. WebGPU acceleration is used when available for 3-5x faster processing."

8. **How do webhooks work?**
   "Configure webhook endpoints in the dashboard. We send POST requests for events like `avatar.created`, `avatar.exported`, and `avatar.deleted` with signed payloads for verification."

9. **Can I self-host Morphaze?**
   "Enterprise plans include a self-hosted option with Docker images and Kubernetes Helm charts. Contact sales for on-premise deployment."

10. **What's the API rate limit?**
    "Free: 100 requests/month. Pro: 10,000 requests/month with burst allowance. Enterprise: unlimited with dedicated infrastructure."

### Accordion Component

```tsx
// apps/web/src/components/landing/FAQAccordion.tsx
<div className="space-y-3 max-w-3xl mx-auto">
  {faqs.map((faq, i) => (
    <FAQItem key={i} question={faq.q} answer={faq.a} />
  ))}
</div>
```

```tsx
// FAQItem — uses <details>/<summary> for native a11y + JS enhancement
<details className="group rounded-xl border border-white/[0.06] bg-white/[0.02] overflow-hidden">
  <summary className="flex items-center justify-between p-5 cursor-pointer text-white font-medium hover:bg-white/[0.03] transition-colors">
    <span>{question}</span>
    <ChevronDown className="w-5 h-5 text-slate-500 transition-transform duration-300 group-open:rotate-180" />
  </summary>
  <div className="px-5 pb-5 text-sm text-slate-400 leading-relaxed">
    {answer}
  </div>
</details>
```

---

## 11. Shared SectionHeader Component

Used by every section for consistent labeling.

```tsx
// apps/web/src/components/landing/SectionHeader.tsx
interface SectionHeaderProps {
  label: string;    // uppercase small label
  title: string;    // main heading
  subtitle?: string;
}

<div className="text-center">
  <span className="text-xs uppercase tracking-[0.2em] text-indigo-400 font-semibold">
    {label}
  </span>
  <h2 className="mt-3 text-3xl md:text-4xl font-bold text-white font-[Manrope]">
    {title}
  </h2>
  {subtitle && (
    <p className="mt-4 text-slate-400 max-w-xl mx-auto">{subtitle}</p>
  )}
</div>
```

---

## 12. Sticky Navigation

```tsx
// apps/web/src/components/landing/StickyNav.tsx
<nav className={cn(
  "fixed top-0 left-0 right-0 z-50 transition-all duration-300",
  scrolled
    ? "bg-[#0A0E17]/80 backdrop-blur-xl border-b border-white/[0.06] py-3"
    : "bg-transparent py-5"
)}>
  <div className="max-w-6xl mx-auto px-6 flex items-center justify-between">
    <Logo className="h-8" />
    <div className="hidden md:flex items-center gap-8">
      {navLinks.map(link => (
        <a
          key={link.id}
          href={`#${link.id}`}
          className={cn(
            "text-sm transition-colors",
            activeSection === link.id ? "text-white" : "text-slate-500 hover:text-slate-300"
          )}
        >
          {link.label}
        </a>
      ))}
    </div>
    <div className="flex items-center gap-3">
      <a href="/login" className="text-sm text-slate-400 hover:text-white transition-colors">
        Log in
      </a>
      <a href="/capture" className="px-4 py-2 rounded-lg bg-indigo-500 text-white text-sm font-medium hover:bg-indigo-400 transition-colors">
        Get Started
      </a>
    </div>
  </div>
</nav>
```

Nav links array: `Features`, `How It Works`, `Pricing`, `Developers`, `FAQ`.

`useScrollSpy` hook tracks which section is in viewport and sets `activeSection`.

---

## 13. Footer

```tsx
<footer className="py-16 px-6 border-t border-white/[0.06] bg-[#080B12]">
  <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-5 gap-8">
    <div className="col-span-2 md:col-span-1">
      <Logo className="h-8 mb-4" />
      <p className="text-sm text-slate-500">The future of digital identity.</p>
    </div>
    <FooterColumn title="Product" links={["Features", "Pricing", "SDK", "Changelog"]} />
    <FooterColumn title="Developers" links={["Documentation", "API Reference", "Templates", "Status"]} />
    <FooterColumn title="Company" links={["About", "Blog", "Careers", "Contact"]} />
    <FooterColumn title="Legal" links={["Privacy", "Terms", "Security", "GDPR"]} />
  </div>
  <div className="max-w-6xl mx-auto mt-12 pt-8 border-t border-white/[0.06] flex flex-col md:flex-row items-center justify-between gap-4">
    <p className="text-xs text-slate-600">&copy; 2026 Morphaze. All rights reserved.</p>
    <div className="flex gap-4">
      <SocialIcon platform="github" />
      <SocialIcon platform="twitter" />
      <SocialIcon platform="discord" />
    </div>
  </div>
</footer>
```

---

## 14. Global Styles and Tailwind Config

### New Tailwind utilities to add

```js
// tailwind.config.ts — extend
{
  fontFamily: {
    display: ['Manrope', 'sans-serif'],
    body: ['Inter', 'sans-serif'],
  },
  colors: {
    morphaze: {
      bg: '#0A0E17',
      surface: 'rgba(255, 255, 255, 0.03)',
      border: 'rgba(255, 255, 255, 0.06)',
      indigo: '#6366F1',
      cyan: '#06B6D4',
    },
  },
  backgroundImage: {
    'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
  },
  animation: {
    'marquee': 'marquee 30s linear infinite',
    'fade-up': 'fadeUp 600ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
    'count-up': 'countUp 1200ms cubic-bezier(0.16, 1, 0.3, 1)',
  },
  keyframes: {
    marquee: {
      '0%': { transform: 'translateX(0)' },
      '100%': { transform: 'translateX(-50%)' },
    },
    fadeUp: {
      '0%': { opacity: '0', transform: 'translateY(24px)' },
      '100%': { opacity: '1', transform: 'translateY(0)' },
    },
  },
}
```

---

## 15. Responsive Breakpoints

| Breakpoint | Layout Changes |
|---|---|
| `< 640px` (mobile) | Single column, hero text centered, stacked CTAs, hamburger nav |
| `640-1024px` (tablet) | 2-column features, condensed pricing |
| `> 1024px` (desktop) | Full layout, hero avatar visible, 3-col grids |

---

## 16. Performance Budget

| Metric | Target |
|---|---|
| LCP | < 1.5s |
| FID | < 50ms |
| CLS | < 0.05 |
| Total JS (landing) | < 150KB gzip |
| Hero avatar GLB | < 2MB, lazy-loaded |
| Font files | Manrope 600-700, Inter 400-500 (subset, < 40KB total) |

### Optimization Strategies

- Hero avatar `<Canvas>` lazy-loaded after LCP fires.
- Below-fold sections code-split via `React.lazy` + `Suspense`.
- Images served as WebP with `<picture>` fallbacks.
- Font subsetting to Latin + Latin Extended only.
- Preload critical fonts: `<link rel="preload" href="..." as="font" crossorigin>`.

---

## 17. Implementation Priority

| Phase | Sections | Effort |
|---|---|---|
| P0 (Week 1) | StickyNav, HeroSection, FeaturesGrid | 3 days |
| P1 (Week 1-2) | HowItWorks, PricingSection, Footer | 2 days |
| P2 (Week 2) | TechnicalProof, DeveloperCTA | 2 days |
| P3 (Week 2-3) | SocialProof, FAQSection | 1 day |
| P4 (Week 3) | Animations, scroll spy, polish | 2 days |

---

## 18. Accessibility Requirements

- All sections have semantic landmarks (`<section>`, `<nav>`, `<footer>`).
- Heading hierarchy: single `<h1>` in hero, `<h2>` per section, `<h3>` for cards.
- Color contrast: all text meets WCAG AA (4.5:1 for body, 3:1 for large text).
- FAQ accordion: native `<details>`/`<summary>` for keyboard + screen reader support.
- Skip link: hidden link at top of page to skip to main content.
- Reduced motion: wrap all animations in `@media (prefers-reduced-motion: no-preference)`.
- Focus styles: `ring-2 ring-indigo-500 ring-offset-2 ring-offset-[#0A0E17]` on all interactive elements.
