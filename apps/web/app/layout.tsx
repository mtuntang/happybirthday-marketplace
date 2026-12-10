import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "@fontsource/press-start-2p";
import "./globals.css";

export const metadata: Metadata = {
  title: "Happy Birthday Marketplace",
  description: "Design a pixel-art party card, preview it live, and share a link.",
};

export const viewport: Viewport = { themeColor: "#ffc4dd" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* The engine's palette (CSS variables), pixel buttons and fonts, shared so the app matches it. */}
        <link rel="stylesheet" href="/play/style.css" />
      </head>
      <body>
        <header className="site-header">
          <Link href="/" className="site-logo">
            ♥ Happy Birthday Marketplace
          </Link>
        </header>
        {children}
      </body>
    </html>
  );
}
