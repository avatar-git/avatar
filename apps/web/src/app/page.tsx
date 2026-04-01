"use client";

/**
 * Root Marketing Homepage — Physical Digitalism
 *
 * The avatar creation app has moved to /create.
 * This page serves the Morphaze marketing landing experience.
 */

import MarketingShell from "@/components/shells/MarketingShell";
import HomePage from "@/components/marketing/HomePage";

export default function RootPage() {
  return (
    <MarketingShell>
      <HomePage />
    </MarketingShell>
  );
}
