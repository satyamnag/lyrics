import type { Metadata, Viewport } from "next";
import { Fraunces, Geist, Noto_Sans_Telugu } from "next/font/google";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const notoTelugu = Noto_Sans_Telugu({
  variable: "--font-noto-telugu",
  subsets: ["telugu"],
  display: "swap",
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Lyrics Calendar · Telugu lyrics, date by date",
    template: "%s · Lyrics Calendar",
  },
  description:
    "A searchable, date-wise archive of Telugu lyrics written by Dr. Ramakanta Rao Chakalakonda. Browse the calendar, read, copy, edit and add lyrics.",
  applicationName: "Lyrics Calendar",
  openGraph: {
    title: "Lyrics Calendar",
    description: "A date-wise archive of Telugu lyrics: browse by calendar, read, copy, edit and add.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#fbf7f0",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${notoTelugu.variable} ${fraunces.variable}`}
    >
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-maroon focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#fff8f0]"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
