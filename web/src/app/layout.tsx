import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PRIMEPLUG · Panel",
  description: "Gestión de las máquinas expendedoras PRIMEPLUG",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#14102a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
