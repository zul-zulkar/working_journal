import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

// Downloaded at build time and served from our own origin.
const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-sans" });

// Applies the saved theme and sidebar width before first paint (no light flash
// in dark mode, no sidebar sliding shut on every load).
// Same key as PREFS_KEY in lib/prefs.ts.
const THEME_SCRIPT = `try{var p=JSON.parse(localStorage.getItem("jkk:prefs:v1")||"{}"),d=document.documentElement.dataset;if(p.theme==="dark")d.theme="dark";if(p.railCollapsed)d.rail="narrow"}catch(e){}`;

export const metadata: Metadata = {
  title: "Jurnal Kegiatan — Bukti Dukung SKP",
  description:
    "Aplikasi jurnaling kegiatan kerja sebagai bukti dukung laporan SKP.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Pins the scale so focusing a field never zooms the page (iOS still allows a
  // deliberate pinch). Fields are also 16px on phones — see globals.css.
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id" data-theme="light" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
