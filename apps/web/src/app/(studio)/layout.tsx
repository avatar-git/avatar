"use client";

import StudioShell from "@/components/shells/StudioShell";

export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <StudioShell>{children}</StudioShell>;
}
