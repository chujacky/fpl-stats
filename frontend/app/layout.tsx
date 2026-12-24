import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import SiteNavigation from "./SiteNavigation";
import "./globals.css";
import "gridjs/dist/theme/mermaid.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "FPL Dashboard",
    template: "%s | FPL Dashboard",
  },
  description:
    "Explore Fantasy Premier League player stats, compare players, and track predicted price changes.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" data-theme="dark">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <SiteNavigation />
        {children}
      </body>
    </html>
  );
}
