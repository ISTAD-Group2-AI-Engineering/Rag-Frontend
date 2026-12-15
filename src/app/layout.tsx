import type { Metadata } from "next";
import { Kantumruy_Pro } from "next/font/google";
import { AppSettingsProvider } from "@/context/AppSettingsContext";
import "./globals.css";

const kantumruyPro = Kantumruy_Pro({
  subsets: ["khmer", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-kantumruy",
  display: "swap",
});

export const metadata: Metadata = {
  title: "RAG Studio — Ollama Document Assistant",
  description: "Bilingual (Khmer & English) RAG chat powered by FastAPI, Docker, Ollama, and Next.js.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${kantumruyPro.variable} dark`} suppressHydrationWarning>
      <body className="antialiased">
        <AppSettingsProvider>{children}</AppSettingsProvider>
      </body>
    </html>
  );
}
