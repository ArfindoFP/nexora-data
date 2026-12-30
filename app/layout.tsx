import type { Metadata, Viewport } from "next";
import { Space_Grotesk } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { GoogleAnalytics } from "@/components/analytics/google-analytics";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { MotionProvider } from "@/components/motion/motion-provider";
import { SiteChrome } from "@/components/site-chrome";
import { getGaMeasurementId } from "@/lib/analytics/env";
import { site } from "@/lib/site";
import { localBusinessJsonLd } from "@/lib/structured-data";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const jakarta = localFont({
  src: "./fonts/PlusJakartaSans-latin.woff2",
  weight: "200 800",
  style: "normal",
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "Servis HP, Laptop, PC & Printer Jakarta Timur · Nexora Data",
    template: "%s · Nexora Data",
  },
  description: site.description,
  keywords: [
    "servis HP",
    "servis HP Terdekat",
    "servis HP Jakarta",
    "servis HP Jakarta Timur",
    "servis laptop",
    "servis laptop Terdekat",
    "servis laptop Jakarta",
    "servis laptop Jakarta Timur",
    "servis PC",
    "servis PC Terdekat",
    "servis PC Jakarta",
    "servis PC Jakarta Timur",
    "servis printer",
    "servis printer Terdekat",
    "servis printer Jakarta",
    "servis printer Jakarta Timur",
    "ganti LCD laptop",
    "service HP Pulo Gebang",
    "upgrade SSD laptop",
    "Nexora Data",
    "Nexora Data Services",
    "Recovery Data",
    "Backup Data",
    "Bitlocker Recovery",
    
    "2026"
  ],
  applicationName: site.name,
  authors: [{ name: site.name }],
  creator: site.name,
  publisher: site.name,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: site.url,
    siteName: site.name,
    title: "Servis HP, Laptop, PC & Printer Jakarta Timur · Nexora Data",
    description: site.description,
    images: [
      {
        url: "/brand/og-nexora.jpg",
        width: 1200,
        height: 630,
        alt: "Nexora Data: servis HP, laptop, PC, dan printer di Jakarta Timur",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Servis HP, Laptop, PC & Printer Jakarta Timur · Nexora Data",
    description: site.description,
    images: ["/brand/og-nexora.jpg"],
  },
  robots: { index: true, follow: true },
  category: "technology",
};

export const viewport: Viewport = {
  themeColor: "#f6f7f9",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id" suppressHydrationWarning className={`${spaceGrotesk.variable} ${jakarta.variable} h-full antialiased`}
    >
      <head>
        <script
          // Adds the class that enables reveal transitions, before first paint.
          dangerouslySetInnerHTML={{
            __html: `document.documentElement.classList.add('js')`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(localBusinessJsonLd),
          }}
        />
      </head>
      <body className="min-h-full bg-paper text-ink">
        <MotionProvider>
          <SiteChrome>{children}</SiteChrome>
        </MotionProvider>
        <CookieConsentBanner />
        <GoogleAnalytics measurementId={getGaMeasurementId()} />
      </body>
    </html>
  );
}

