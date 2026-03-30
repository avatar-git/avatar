import type { Metadata, Viewport } from "next";
import { Inter, Manrope } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const manrope = Manrope({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-manrope",
});

export const metadata: Metadata = {
  title: "Morphaze — The Future of Digital Identity",
  description: "Create detailed 3D avatars from a single selfie. Browser-native pipeline, 52 ARKit blendshapes, multi-format export. Free, private, no sign-up required.",
  manifest: "/manifest.json",
  icons: [
    { rel: "icon", url: "/icons/icon-192.png", sizes: "192x192" },
    { rel: "apple-touch-icon", url: "/icons/icon-512.png" },
  ],
  keywords: ["avatar", "3D avatar", "digital identity", "detailed", "browser-native", "WebGL", "FLAME", "blendshapes", "VRM", "GLB", "MetaHuman"],
  openGraph: {
    title: "Morphaze — The Future of Digital Identity",
    description: "Create detailed 3D avatars from a single selfie. Browser-native. Privacy-first. Free.",
    type: "website",
    siteName: "Morphaze",
  },
  twitter: {
    card: "summary_large_image",
    title: "Morphaze — The Future of Digital Identity",
    description: "Create detailed 3D avatars from a single selfie. Browser-native. Privacy-first. Free.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#0A0E17",
};

/**
 * Root Layout with i18n + RTL Support
 *
 * Supported languages: en, ar, es, fr, de, zh, ja, ko, hi, pt, tr, ru
 * RTL languages (Arabic): layout auto-mirrors via CSS `dir="rtl"`
 *
 * Tailwind RTL: Use `start/end` instead of `left/right`:
 *   - `ms-4` (margin-start) instead of `ml-4`
 *   - `pe-4` (padding-end) instead of `pr-4`
 *   - `text-start` instead of `text-left`
 *   - `border-s-4` (border-start) instead of `border-l-4`
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" dir="ltr" className={`dark ${inter.variable} ${manrope.variable}`} suppressHydrationWarning>
      <head>
        {/* TODO L-1: Replace dangerouslySetInnerHTML with Next.js <Script> component or external script file */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              // Service Worker registration
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', () => {
                  navigator.serviceWorker.register('/sw.js');
                });
              }
              // Detect stored locale or browser language for RTL
              (function() {
                var stored = null;
                try { stored = localStorage.getItem('morphaze-locale'); } catch(e) {}
                var lang = stored || (navigator.language && navigator.language.split('-')[0]) || 'en';
                var rtlLangs = ['ar', 'he', 'ur', 'fa'];
                if (rtlLangs.includes(lang)) {
                  document.documentElement.dir = 'rtl';
                }
                document.documentElement.lang = lang;
              })();
            `,
          }}
        />
      </head>
      <body className="min-h-screen bg-bg-primary text-text-primary font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
