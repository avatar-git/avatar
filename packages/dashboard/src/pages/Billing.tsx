/**
 * Billing Page — Elegant plan comparison, subscription management, invoice history.
 */

import { useState } from 'react';

interface Plan {
  id: string;
  name: string;
  price: string;
  period: string;
  description: string;
  avatars: string;
  features: Array<{ text: string; included: boolean }>;
  popular?: boolean;
}

interface Invoice {
  id: string;
  date: string;
  amount: string;
  status: 'paid' | 'pending' | 'failed';
}

const PLANS: Plan[] = [
  {
    id: 'free',
    name: 'Free',
    price: '$0',
    period: '/month',
    description: 'Perfect for prototyping and personal projects',
    avatars: '100 avatars/month',
    features: [
      { text: 'Web SDK', included: true },
      { text: 'REST API access', included: true },
      { text: 'GLB export', included: true },
      { text: 'Community support', included: true },
      { text: 'Unity SDK', included: false },
      { text: 'VRM export', included: false },
      { text: 'Custom branding', included: false },
      { text: 'Priority support', included: false },
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    price: '$49',
    period: '/month',
    description: 'For teams shipping avatar experiences at scale',
    avatars: '6,000 avatars/month',
    popular: true,
    features: [
      { text: 'Web SDK', included: true },
      { text: 'REST API access', included: true },
      { text: 'GLB + VRM export', included: true },
      { text: 'Unity SDK', included: true },
      { text: 'Custom branding', included: true },
      { text: '$0.15 per overage avatar', included: true },
      { text: 'Priority email support', included: true },
      { text: 'Unreal SDK', included: false },
    ],
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    description: 'Dedicated infrastructure and premium support',
    avatars: 'Unlimited avatars',
    features: [
      { text: 'All Pro features', included: true },
      { text: 'Unreal SDK', included: true },
      { text: 'MetaHuman conform', included: true },
      { text: 'Custom avatar templates', included: true },
      { text: 'Dedicated infrastructure', included: true },
      { text: '99.9% SLA', included: true },
      { text: 'Dedicated support engineer', included: true },
      { text: 'Custom contracts', included: true },
    ],
  },
];

const MOCK_INVOICES: Invoice[] = [
  { id: 'inv_001', date: '2026-03-01', amount: '$49.00', status: 'paid' },
  { id: 'inv_002', date: '2026-02-01', amount: '$49.00', status: 'paid' },
  { id: 'inv_003', date: '2026-01-01', amount: '$49.00', status: 'paid' },
];

function IconCheck() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function IconMinus() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

function IconDownload() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function IconHelpCircle() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export function BillingPage() {
  const [currentPlan] = useState('pro');

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="font-display text-2xl font-bold text-white">Billing</h1>
        <p className="text-sm text-white/40 mt-1">Manage your subscription and view invoices</p>
      </div>

      {/* Current plan badge */}
      <div className="glass-panel rounded-xl p-5 mb-8 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-lg bg-indigo-500/15 flex items-center justify-center">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-indigo-400">
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
          </div>
          <div>
            <div className="text-sm font-semibold text-white/80">Current Plan</div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-lg font-bold text-white">Pro</span>
              <span className="badge badge-blue">Active</span>
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-sm text-white/40">Next billing date</div>
          <div className="text-sm font-semibold text-white/70">April 1, 2026</div>
        </div>
      </div>

      {/* Plan cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
        {PLANS.map((plan) => {
          const isCurrent = plan.id === currentPlan;
          const isPopular = plan.popular;

          return (
            <div
              key={plan.id}
              className={`relative rounded-xl p-6 transition-all duration-300 ${
                isPopular
                  ? 'glass-panel border-indigo-500/40 shadow-lg shadow-indigo-500/10'
                  : 'glass-panel'
              } ${isCurrent ? 'ring-1 ring-indigo-500/30' : ''}`}
            >
              {/* Popular badge */}
              {isPopular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <span className="px-3 py-1 rounded-full text-[11px] font-semibold bg-indigo-500 text-white shadow-lg shadow-indigo-500/30">
                    Most Popular
                  </span>
                </div>
              )}

              {/* Plan header */}
              <div className={`mb-5 ${isPopular ? 'mt-2' : ''}`}>
                <h3 className="font-display text-lg font-bold text-white">{plan.name}</h3>
                <p className="text-xs text-white/35 mt-1">{plan.description}</p>
              </div>

              {/* Price */}
              <div className="mb-5">
                <span className="text-3xl font-extrabold text-white">{plan.price}</span>
                {plan.period && <span className="text-sm text-white/30 ml-1">{plan.period}</span>}
              </div>

              {/* Avatars quota */}
              <div className="mb-5 px-3 py-2 rounded-lg bg-white/[0.04] text-center">
                <span className="text-xs font-semibold text-white/50">{plan.avatars}</span>
              </div>

              {/* Features */}
              <div className="space-y-2.5 mb-6">
                {plan.features.map((feature, i) => (
                  <div key={i} className="flex items-center gap-2.5">
                    {feature.included ? (
                      <span className="text-emerald-400 shrink-0">
                        <IconCheck />
                      </span>
                    ) : (
                      <span className="text-white/15 shrink-0">
                        <IconMinus />
                      </span>
                    )}
                    <span className={`text-xs ${feature.included ? 'text-white/60' : 'text-white/20'}`}>
                      {feature.text}
                    </span>
                  </div>
                ))}
              </div>

              {/* CTA */}
              {isCurrent ? (
                <div className="w-full py-2.5 rounded-lg text-center text-sm font-medium text-white/30 border border-white/[0.08]">
                  Current Plan
                </div>
              ) : plan.id === 'enterprise' ? (
                <button
                  type="button"
                  className="w-full py-2.5 rounded-lg text-center text-sm font-semibold text-indigo-400 border border-indigo-500/30 hover:bg-indigo-500/10 hover:border-indigo-500/50 transition-all duration-200 cursor-pointer"
                >
                  Contact Sales
                </button>
              ) : plan.id === 'free' ? (
                <button
                  type="button"
                  className="w-full py-2.5 rounded-lg text-center text-sm font-medium text-white/40 border border-white/[0.08] hover:border-white/20 hover:text-white/60 transition-all duration-200 cursor-pointer"
                >
                  Downgrade
                </button>
              ) : (
                <button type="button" className="w-full btn-primary justify-center">
                  Upgrade
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Invoice history */}
      <div className="mb-8">
        <h2 className="font-display text-base font-semibold text-white/80 mb-4">Invoice History</h2>
        <div className="glass-panel rounded-xl overflow-hidden">
          {/* Table header */}
          <div className="flex items-center px-5 py-3 border-b border-white/[0.06] text-[11px] font-semibold text-white/30 uppercase tracking-wider">
            <span className="w-[140px]">Date</span>
            <span className="w-[140px]">Invoice ID</span>
            <span className="w-[100px]">Amount</span>
            <span className="flex-1">Status</span>
            <span className="w-[80px] text-right">Receipt</span>
          </div>

          {MOCK_INVOICES.map((invoice) => (
            <div
              key={invoice.id}
              className="flex items-center px-5 py-3.5 border-b border-white/[0.04] hover:bg-white/[0.02] transition-colors"
            >
              <span className="w-[140px] text-[13px] text-white/60">{invoice.date}</span>
              <code className="w-[140px] text-[12px] text-white/30 font-mono">{invoice.id}</code>
              <span className="w-[100px] text-[13px] text-white/70 font-medium">{invoice.amount}</span>
              <span className="flex-1">
                <span className={`badge ${
                  invoice.status === 'paid' ? 'badge-green' :
                  invoice.status === 'pending' ? 'badge-yellow' :
                  'badge-red'
                } text-[10px]`}>
                  {invoice.status.charAt(0).toUpperCase() + invoice.status.slice(1)}
                </span>
              </span>
              <span className="w-[80px] flex justify-end">
                <button
                  type="button"
                  className="p-1.5 rounded-md hover:bg-white/[0.08] text-white/30 hover:text-white/60 transition-all"
                  title="Download invoice"
                >
                  <IconDownload />
                </button>
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Help link */}
      <div className="flex items-center justify-center gap-2 text-white/25 text-sm">
        <IconHelpCircle />
        <span>Need help choosing a plan?</span>
        <a href="#" className="text-indigo-400 hover:text-indigo-300 transition-colors font-medium">
          Talk to our team
        </a>
      </div>
    </div>
  );
}
