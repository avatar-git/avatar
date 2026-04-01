import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact — Morphaze",
  description:
    "Get in touch with the Morphaze team. General inquiries, enterprise sales, developer support, and security reports.",
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
