import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "2027 Dashboard",
  description: "A calm weekly planner and monthly goals.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  appleWebApp: { capable: true, title: "2027", statusBarStyle: "default" },
  icons: { apple: `${process.env.BASE_PATH ?? ""}/apple-touch-icon.png`, icon: `${process.env.BASE_PATH ?? ""}/icon-192.png` },
};

export const viewport: Viewport = { themeColor: "#f7f5f0", viewportFit: "cover" };

/**
 * The page may only load its own files and may only talk to GitHub, so nothing
 * else can receive the data or the key.
 */
const POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self' https://api.github.com",
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {process.env.NODE_ENV === "production" && (
          <meta httpEquiv="Content-Security-Policy" content={POLICY} />
        )}
      </head>
      <body>{children}</body>
    </html>
  );
}
