import type { Metadata } from "next";
import { Noto_Sans_Khmer, Plus_Jakarta_Sans } from "next/font/google";
import { AppSettingsProvider } from "@/context/AppSettingsContext";
import "./globals.css";

// Gemini-style typography: clean geometric sans (English) + Google's Noto Sans Khmer (Khmer)
const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-gemini-en",
  display: "swap",
});

const notoSansKhmer = Noto_Sans_Khmer({
  subsets: ["khmer"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-gemini-km",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Studio Reviewer — Ollama Document Assistant",
  description: "Bilingual (Khmer & English) RAG chat powered by FastAPI, Docker, Ollama, and Next.js.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${notoSansKhmer.variable} dark`}
      suppressHydrationWarning
    >
      <body className="antialiased">
        <AppSettingsProvider>{children}</AppSettingsProvider>
      </body>
    </html>
  );
}
