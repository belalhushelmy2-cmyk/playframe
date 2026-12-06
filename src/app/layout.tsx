import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Playframe — self-hosted video embeds",
    template: "%s · Playframe",
  },
  description:
    "Open-source video embeds with a custom player, signed links, domain locks and analytics. Playback streams straight from YouTube's CDN.",
  applicationName: "Playframe",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#07080a",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh font-sans text-mist-100 antialiased">{children}</body>
    </html>
  );
}
