import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { kebijakanPrivasi } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Kebijakan Privasi",
  description: kebijakanPrivasi.description,
  alternates: { canonical: "/privasi" },
  openGraph: {
    title: "Kebijakan Privasi · Nexora Data",
    description: kebijakanPrivasi.description,
    url: "/privasi",
  },
};

export default function PrivasiPage() {
  return <LegalPage doc={kebijakanPrivasi} />;
}
