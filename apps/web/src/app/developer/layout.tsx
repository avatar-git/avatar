"use client";

import DevPortalShell from "@/components/shells/DevPortalShell";

export default function DeveloperLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DevPortalShell>{children}</DevPortalShell>;
}
