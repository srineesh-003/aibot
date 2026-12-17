import type { Metadata } from "next";
import "./globals.css";
import { MarketingMemoryProvider } from "@/context/MarketingMemoryContext";

export const metadata: Metadata = {
  title: "Marketing Memory AI — Persistent Content Strategy Agent",
  description:
    "AI-powered marketing content strategy agent with Hindsight persistent memory, brand voice learning, and performance analytics.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 text-slate-900">
        <MarketingMemoryProvider>{children}</MarketingMemoryProvider>
      </body>
    </html>
  );
}
