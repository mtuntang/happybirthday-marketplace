import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "@fontsource/pixelify-sans/latin-400.css";
import "@fontsource/pixelify-sans/latin-600.css";
import { UserMenu } from "../components/UserMenu";
import { ENGINE_BASE } from "../lib/engine";
import { currentUser } from "../lib/session";
import { SHARE_SIZE, sharePicture } from "../lib/share";
import "./globals.css";

const DESCRIPTION = "Make a pixel art party card they can play: a tiny pet, games, and your own photos and words inside.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.BETTER_AUTH_URL || "http://localhost:3000"),
  icons: { icon: "/heart.svg" },
  title: { default: "Pixel Party", template: "%s · Pixel Party" },
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: "Pixel Party", title: "Pixel Party: cards you can play", description: DESCRIPTION, images: [{ url: sharePicture("site"), ...SHARE_SIZE, alt: "A pup at a pixel art birthday party" }] },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#ffc4dd" };

const PIXEL_DIGITS = `@font-face { font-family: "Pixel Digits"; src: url("${ENGINE_BASE}fonts/press-start-2p-latin-400-normal.woff2") format("woff2"); unicode-range: U+0030-0039; size-adjust: 64%; font-display: swap; }`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en">
      <head>
        {/* The engine's palette (CSS variables), pixel buttons and fonts, shared so the app matches it. */}
        <link rel="stylesheet" href={`${ENGINE_BASE}style.css`} />
        <style>{PIXEL_DIGITS}</style>
      </head>
      <body>
        <header className="site-header">
          <Link href="/" className="site-logo">
            ♥ Pixel Party
          </Link>
          <nav className="site-nav" aria-label="Account">
            {user ? (
              <UserMenu name={user.name} />
            ) : (
              <>
                <Link href="/sign-in">Sign in</Link>
                <Link href="/sign-up">Sign up</Link>
              </>
            )}
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
