import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "@fontsource/press-start-2p";
import "@fontsource/pixelify-sans/latin-400.css";
import "@fontsource/pixelify-sans/latin-600.css";
import { UserMenu } from "../components/UserMenu";
import { currentUser } from "../lib/session";
import "./globals.css";

export const metadata: Metadata = {
  icons: { icon: "/heart.svg" },
  title: { default: "Pixel Party", template: "%s · Pixel Party" },
  description: "Design a pixel-art party card, preview it live, and share a link.",
};

export const viewport: Viewport = { themeColor: "#ffc4dd" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const user = await currentUser();
  return (
    <html lang="en">
      <head>
        {/* The engine's palette (CSS variables), pixel buttons and fonts, shared so the app matches it. */}
        <link rel="stylesheet" href="/play/style.css" />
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
