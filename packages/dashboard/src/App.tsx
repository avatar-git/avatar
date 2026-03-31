/**
 * Dashboard App — Premium developer console with glass-panel sidebar navigation.
 *
 * Pages: Projects, API Keys, Usage, Billing, Webhooks, Settings
 */

import { useState } from 'react';
import { ProjectsPage } from './pages/Projects';
import { ApiKeysPage } from './pages/ApiKeys';
import { UsagePage } from './pages/Usage';
import { BillingPage } from './pages/Billing';

type Page = 'projects' | 'keys' | 'usage' | 'billing' | 'webhooks' | 'settings';

interface NavItem {
  id: Page;
  label: string;
  icon: React.ReactNode;
}

/* ---------- Inline SVG Icons ---------- */

function IconProjects() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="18" rx="2" />
      <path d="M2 9h20" />
      <path d="M10 3v6" />
    </svg>
  );
}

function IconKeys() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
    </svg>
  );
}

function IconUsage() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 20V10" />
      <path d="M12 20V4" />
      <path d="M6 20v-6" />
    </svg>
  );
}

function IconBilling() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="1" y="4" width="22" height="16" rx="2" />
      <path d="M1 10h22" />
    </svg>
  );
}

function IconWebhooks() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function IconSettings() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function IconDocs() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

function IconExternal() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

const NAV_ITEMS: NavItem[] = [
  { id: 'projects', label: 'Projects', icon: <IconProjects /> },
  { id: 'keys', label: 'API Keys', icon: <IconKeys /> },
  { id: 'usage', label: 'Usage', icon: <IconUsage /> },
  { id: 'billing', label: 'Billing', icon: <IconBilling /> },
  { id: 'webhooks', label: 'Webhooks', icon: <IconWebhooks /> },
  { id: 'settings', label: 'Settings', icon: <IconSettings /> },
];

export function App() {
  const [activePage, setActivePage] = useState<Page>('projects');
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const renderPage = () => {
    switch (activePage) {
      case 'projects': return <ProjectsPage />;
      case 'keys': return <ApiKeysPage />;
      case 'usage': return <UsagePage />;
      case 'billing': return <BillingPage />;
      case 'webhooks': return <PlaceholderPage title="Webhooks" description="Configure webhook endpoints for real-time event delivery." />;
      case 'settings': return <PlaceholderPage title="Settings" description="Organization settings, branding, domain binding." />;
    }
  };

  return (
    <div className="flex w-screen h-screen bg-[#0A0E17] text-white overflow-hidden">
      {/* Sidebar */}
      <nav className="w-[260px] flex-shrink-0 glass-panel flex flex-col border-r border-white/10 relative">
        {/* Logo */}
        <div className="px-5 pt-6 pb-5">
          <h1 className="font-display text-xl font-extrabold gradient-text tracking-tight">
            Morphaze
          </h1>
          <span className="text-[11px] text-white/40 font-medium tracking-wide uppercase mt-0.5 block">
            Developer Console
          </span>
        </div>

        {/* Org badge */}
        <div className="mx-4 mb-4 px-3 py-2.5 rounded-lg bg-white/[0.03] border border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center text-[11px] font-bold">
              P
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-semibold text-white/90 truncate">Personal</div>
              <div className="text-[10px] text-white/40 font-medium">Free Plan</div>
            </div>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-white/30">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </div>
        </div>

        {/* Nav items */}
        <div className="flex-1 px-3 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const isActive = activePage === item.id;
            return (
              <button
                type="button"
                key={item.id}
                onClick={() => setActivePage(item.id)}
                className={`
                  w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium
                  transition-all duration-150 cursor-pointer border-l-2 group relative
                  ${isActive
                    ? 'bg-accent/10 text-white border-l-accent'
                    : 'text-white/50 hover:text-white/80 hover:bg-white/[0.04] border-l-transparent'
                  }
                `}
              >
                <span className={`transition-colors duration-150 ${isActive ? 'text-accent' : 'text-white/40 group-hover:text-white/60'}`}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
                {isActive && (
                  <div className="absolute right-2 w-1.5 h-1.5 rounded-full bg-accent" />
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom section */}
        <div className="px-3 pb-5 space-y-2">
          {/* Docs link */}
          <a
            href="https://docs.morphaze.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-white/40 hover:text-white/70 hover:bg-white/[0.04] transition-all duration-150"
          >
            <IconDocs />
            <span>Documentation</span>
            <span className="ml-auto">
              <IconExternal />
            </span>
          </a>

          {/* Divider */}
          <div className="border-t border-white/[0.06] my-2" />

          {/* User */}
          <div className="flex items-center gap-3 px-3 py-2">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-400 to-purple-600 flex items-center justify-center text-xs font-bold ring-2 ring-white/10">
              U
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[13px] font-medium text-white/80 truncate">developer@morphaze.com</div>
            </div>
          </div>
        </div>
      </nav>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto bg-[#0A0E17]">
        <div className="max-w-[1400px] mx-auto">
          {renderPage()}
        </div>
      </main>
    </div>
  );
}

function PlaceholderPage({ title, description }: { title: string; description: string }) {
  return (
    <div className="p-8">
      <h1 className="font-display text-2xl font-bold text-white mb-2">{title}</h1>
      <p className="text-white/40 text-sm">{description}</p>
      <div className="mt-8 glass-panel rounded-xl p-12 text-center">
        <div className="w-12 h-12 mx-auto mb-4 rounded-xl bg-white/[0.05] flex items-center justify-center">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-white/30">
            <circle cx="12" cy="12" r="10" />
            <path d="M12 6v6l4 2" />
          </svg>
        </div>
        <p className="text-white/30 text-sm font-medium">Coming soon</p>
        <p className="text-white/20 text-xs mt-1">This feature is under development</p>
      </div>
    </div>
  );
}
