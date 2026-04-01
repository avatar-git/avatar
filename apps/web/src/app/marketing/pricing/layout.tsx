import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pricing — Morphaze",
  description:
    "Free, Pro ($800/mo), and Enterprise plans. Honest pricing for browser-first avatar creation. Start free, scale when you need to.",
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
