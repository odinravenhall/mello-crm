import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@/ui/signal.css";
import "@/ui/moby.css";
import "@/ui/motion.css";

export const metadata: Metadata = {
  title: { default: "Mello", template: "Mello" },
  description: "CRM Telegram privé de l'agence.",
  robots: { index: false, follow: false },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: { url: "/apple-icon.png", sizes: "180x180" },
  },
};
export const viewport: Viewport = { themeColor: "#0B0D0C", colorScheme: "dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className="dark">
      <body>{children}</body>
    </html>
  );
}
