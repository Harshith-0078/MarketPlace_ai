import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { hasGeoapifyKey } from "@/lib/geoapify";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const instrument = Instrument_Serif({
  variable: "--font-instrument",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "MarketPlace AI — Find the right business for your location",
    template: "%s · MarketPlace AI",
  },
  description:
    "Explore which neighbourhood businesses suit a location, assess a chosen idea on demand, competition, access, cost and fit, and stress-test the numbers before you sign a lease.",
  applicationName: "MarketPlace AI",
  keywords: [
    "business location analysis",
    "locality business ideas",
    "small business India",
    "market feasibility",
    "Bengaluru business ideas",
  ],
};

export const viewport: Viewport = {
  themeColor: "#0B2C4D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const live = hasGeoapifyKey();

  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${instrument.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <div className="top-stripe" aria-hidden="true" />
        <SiteHeader live={live} />
        <main id="main-content" className="flex-1">
          {children}
        </main>
        <SiteFooter live={live} />
      </body>
    </html>
  );
}
