"use client";

import { useState, useCallback, type ReactNode } from "react";

const NAV_LINKS = [
  { label: "Product", href: "/product" },
  { label: "Studio", href: "/studio" },
  { label: "Developers", href: "/developers" },
  { label: "Pricing", href: "/pricing" },
  { label: "Enterprise", href: "/enterprise" },
] as const;

const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Avatar Studio", href: "/studio" },
      { label: "SDK", href: "/developers/sdk" },
      { label: "Pricing", href: "/pricing" },
      { label: "Changelog", href: "/changelog" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/about" },
      { label: "Blog", href: "/blog" },
      { label: "Careers", href: "/careers" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    title: "Developers",
    links: [
      { label: "Documentation", href: "/docs" },
      { label: "API Reference", href: "/developers/api" },
      { label: "Status", href: "/status" },
      { label: "Community", href: "/community" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Privacy", href: "/privacy" },
      { label: "Terms", href: "/terms" },
      { label: "Security", href: "/security" },
      { label: "GDPR", href: "/gdpr" },
    ],
  },
] as const;

interface MarketingShellProps {
  children: ReactNode;
}

export default function MarketingShell({ children }: MarketingShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const toggleMenu = useCallback(() => setMobileMenuOpen((v) => !v), []);

  return (
    <div className="min-h-screen flex flex-col bg-bg-primary">
      {/* Navbar */}
      <header className="fixed top-0 inset-x-0 z-50">
        <nav className="bg-white/[0.03] backdrop-blur-xl border-b border-white/[0.06]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16">
              {/* Logo */}
              <a href="/" className="flex items-center gap-2 shrink-0">
                <div className="w-8 h-8 rounded-lg bg-accent-primary flex items-center justify-center">
                  <span className="text-white font-bold text-sm font-[family-name:var(--font-manrope)]">M</span>
                </div>
                <span className="text-white font-semibold text-lg font-[family-name:var(--font-manrope)] hidden sm:block">
                  Morphaze
                </span>
              </a>

              {/* Desktop nav */}
              <div className="hidden md:flex items-center gap-1">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    className="px-3 py-2 text-sm text-slate-300 hover:text-white transition-colors rounded-lg hover:bg-white/[0.04]"
                  >
                    {link.label}
                  </a>
                ))}
              </div>

              {/* CTA buttons */}
              <div className="hidden md:flex items-center gap-3">
                <a href="/sign-in" className="btn-ghost text-sm">
                  Sign In
                </a>
                <a href="/get-started" className="btn-primary text-sm">
                  Get Started
                </a>
              </div>

              {/* Mobile hamburger */}
              <button
                type="button"
                onClick={toggleMenu}
                className="md:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.04] transition-colors"
                aria-label="Toggle navigation menu"
                aria-expanded={mobileMenuOpen}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  {mobileMenuOpen ? (
                    <>
                      <line x1="6" y1="6" x2="18" y2="18" />
                      <line x1="6" y1="18" x2="18" y2="6" />
                    </>
                  ) : (
                    <>
                      <line x1="4" y1="7" x2="20" y2="7" />
                      <line x1="4" y1="12" x2="20" y2="12" />
                      <line x1="4" y1="17" x2="20" y2="17" />
                    </>
                  )}
                </svg>
              </button>
            </div>
          </div>

          {/* Mobile menu */}
          {mobileMenuOpen && (
            <div className="md:hidden border-t border-white/[0.06] bg-white/[0.03] backdrop-blur-xl">
              <div className="px-4 py-3 space-y-1">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    className="block px-3 py-2.5 text-sm text-slate-300 hover:text-white hover:bg-white/[0.04] rounded-lg transition-colors"
                  >
                    {link.label}
                  </a>
                ))}
                <hr className="border-white/[0.06] my-2" />
                <a href="/sign-in" className="block px-3 py-2.5 text-sm text-slate-300 hover:text-white">
                  Sign In
                </a>
                <a href="/get-started" className="block px-3 py-2.5 text-sm font-medium text-accent-primary">
                  Get Started
                </a>
              </div>
            </div>
          )}
        </nav>
      </header>

      {/* Main content (offset for fixed navbar) */}
      <main className="flex-1 pt-16">{children}</main>

      {/* Footer */}
      <footer className="border-t border-white/[0.06] bg-white/[0.01]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.title}>
                <h4 className="text-sm font-semibold text-white mb-4 font-[family-name:var(--font-manrope)]">
                  {col.title}
                </h4>
                <ul className="space-y-2.5">
                  {col.links.map((link) => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        className="text-sm text-slate-400 hover:text-white transition-colors"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-12 pt-8 border-t border-white/[0.06] text-center">
            <p className="text-xs text-slate-500">
              &copy; {new Date().getFullYear()} Morphaze. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
