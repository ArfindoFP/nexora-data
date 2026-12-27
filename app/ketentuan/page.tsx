import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { ketentuanLayanan } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Ketentuan Layanan",
  description: ketentuanLayanan.description,
  alternates: { canonical: "/ketentuan" },
  openGraph: {
    title: "Ketentuan Layanan · Nexora Data",
    description: ketentuanLayanan.description,
    url: "/ketentuan",
  },
};

export default function KetentuanPage() {
  return <LegalPage doc={ketentuanLayanan} />;
}
