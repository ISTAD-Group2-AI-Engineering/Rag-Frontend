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

const SPARKLES_FAVICON_DATA_URI =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#f4f4f5"/><g transform="translate(6 6) scale(0.8333)" fill="none" stroke="#141414" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/></g></svg>`,
  );

export const metadata: Metadata = {
  title: "Studio Reviewer — Ollama Document Assistant",
  description: "Bilingual (Khmer & English) RAG chat powered by FastAPI, Docker, Ollama, and Next.js.",
  icons: {
    icon: [{ url: SPARKLES_FAVICON_DATA_URI, type: "image/svg+xml" }],
    shortcut: [SPARKLES_FAVICON_DATA_URI],
  },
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
