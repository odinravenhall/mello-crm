import { JetBrains_Mono, Poppins, Space_Grotesk } from "next/font/google";

// Polices de Mello. DA « Signal » : Space Grotesk pour tout, JetBrains Mono pour les chiffres et les heures.
// DA « Moby » (essai A/B, 08/12/2026) : Poppins partout, chiffres compris.
const sans = Space_Grotesk({ subsets: ["latin"], variable: "--font-sg", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-sg-mono", display: "swap" });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-mb", display: "swap" });
export const fontVars = `${sans.variable} ${mono.variable} ${poppins.variable}`;
