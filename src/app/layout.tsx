import type { Metadata } from "next";
import { Inter, Noto_Sans_Khmer } from "next/font/google";
import { AppSettingsProvider } from "@/context/AppSettingsContext";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const notoKhmer = Noto_Sans_Khmer({
  subsets: ["khmer"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-khmer",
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
    <html lang="en" className={`${inter.variable} ${notoKhmer.variable} dark`} suppressHydrationWarning>
      <body className="antialiased">
        <AppSettingsProvider>{children}</AppSettingsProvider>
      </body>
    </html>
  );
}
