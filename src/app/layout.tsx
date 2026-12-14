import type { Metadata } from "next";
import { Geist_Mono, Outfit } from "next/font/google";
import { Suspense } from "react";

import { QueryProvider } from "@/components/providers/query-provider";
import { Toaster } from "@/components/ui/sonner";

import "./globals.css";

const outfit = Outfit({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pokestash",
  description:
    "Inventory your Pokémon TCG collection and build decks from cards you own.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <QueryProvider>
          <Suspense fallback={null}>{children}</Suspense>
          <Toaster richColors closeButton />
        </QueryProvider>
      </body>
    </html>
  );
}
