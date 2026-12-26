import type { Metadata } from "next";
import { WelcomePortal } from "@/components/welcome/welcome-portal";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Selamat Datang",
  description: `Selamat datang di ${site.name}. Servis HP, laptop, PC, dan printer di Pulo Gebang, Cakung, Jakarta Timur. Diagnosa gratis.`,
  alternates: { canonical: "/selamat-datang" },
  robots: { index: false, follow: true },
};

export default function WelcomePage() {
  return <WelcomePortal />;
}
