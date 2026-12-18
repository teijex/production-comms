import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "PRODUCTION COMMS — Every crew. One connection.",
    template: "%s · PRODUCTION COMMS",
  },
  description:
    "Professional browser-based production intercom with open full-duplex voice, channels and environmental noise cancellation.",
};

export const viewport: Viewport = {
  themeColor: "#0a0c10",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-charcoal-950 antialiased">{children}</body>
    </html>
  );
}
