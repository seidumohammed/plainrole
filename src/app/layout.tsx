import type { Metadata } from "next";
import { Hanken_Grotesk, Young_Serif } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

// Downloaded when the site is built and served from our own address.
const body = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-body" });
const heading = Young_Serif({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-heading",
});

export const metadata: Metadata = {
  title: { default: "Plainrole", template: "%s | Plainrole" },
  description:
    "A demonstration job site where every job shows its pay, place, hours and closing date first.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${heading.variable}`}>
      <body>
        <noscript>
          {/* Without JavaScript the "Show filters" button cannot work. */}
          <style>{`#filters{display:block!important}.show-filters{display:none!important}`}</style>
        </noscript>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header>
          <p className="notice">
            This is a demonstration. The companies and jobs are invented.
          </p>
          <div className="site-header">
            <Link className="brand" href="/">
              Plainrole
            </Link>
            <nav aria-label="Main">
              <Link href="/jobs">Jobs</Link>
              <Link href="/companies">Companies</Link>
              <Link href="/employers">For employers</Link>
            </nav>
          </div>
        </header>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <footer className="site-footer">
          <p>Plainrole is a portfolio project. Nobody can get a job here.</p>
        </footer>
      </body>
    </html>
  );
}
