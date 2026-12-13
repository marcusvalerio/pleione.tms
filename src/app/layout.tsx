import type { Metadata, Viewport } from "next";
import { Inter, Newsreader, Space_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const newsreader = Newsreader({ subsets: ["latin"], variable: "--font-newsreader", style: ["normal", "italic"], weight: ["500", "600"], display: "swap" });
/*
 * Gambetta local (pronto para ativar; ver docs/fontes.md).
 * next/font/local falha o build se o arquivo não existir, por isso fica comentado até os .woff2
 * estarem em src/app/fonts/. Para ativar:
 *   1. descomente o import e o bloco abaixo;
 *   2. some `${gambetta.variable}` na className do <html>;
 *   3. apague o <link> do Fontshare no <head>;
 *   4. em globals.css, troque "Gambetta" por var(--font-gambetta) em --font-display.
 *
 * import localFont from "next/font/local";
 * const gambetta = localFont({
 *   src: [
 *     { path: "./fonts/Gambetta-Medium.woff2", weight: "500", style: "normal" },
 *     { path: "./fonts/Gambetta-MediumItalic.woff2", weight: "500", style: "italic" },
 *     { path: "./fonts/Gambetta-Semibold.woff2", weight: "600", style: "normal" },
 *   ],
 *   variable: "--font-gambetta",
 *   display: "swap",
 *   fallback: ["Newsreader", "Georgia", "serif"],
 * });
 */

const spaceMono = Space_Mono({ subsets: ["latin"], variable: "--font-space-mono", weight: ["400", "700"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "PLEIONE TMS", template: "%s · PLEIONE TMS" },
  description: "Gestão de transportes: cargas, roteiros, fretes, rastreio e entrega.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FBF1E4" },
    { media: "(prefers-color-scheme: dark)", color: "#161D1B" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${newsreader.variable} ${spaceMono.variable}`} suppressHydrationWarning>
      <head>
        {/* Gambetta (Fontshare) é a fonte de títulos da marca; Newsreader é o substituto se não carregar.
            Redes que bloqueiam api.fontshare.com caem no Newsreader. Troca para arquivo local: docs/fontes.md. */}
        <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=gambetta@500,501,600&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
