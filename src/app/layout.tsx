import type { Metadata } from "next";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "HarmonizeRx — AI-assisted dataset harmonization for research",
    template: "%s · HarmonizeRx",
  },
  description:
    "Compare two healthcare-research datasets, review proposed variable mappings, resolve unit and encoding conflicts, and export a transparent harmonization plan with full provenance.",
  applicationName: "HarmonizeRx",
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
