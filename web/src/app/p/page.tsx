import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { TipPage } from "./TipPage";

// Page de pourboire envoyée aux fans (09/12/2026) : publique, ouverte par le jeton du lien (?t=…) ou, dans la Mini App
// du bot PPV, par le paramètre de démarrage (startapp). Voir tg/tips.js.
export const metadata: Metadata = { title: "Un petit pourboire 💝", robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#160d14", colorScheme: "dark", width: "device-width", initialScale: 1, maximumScale: 1 };

export default function Page() {
  return (
    <>
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      <TipPage />
    </>
  );
}
