import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Suspense } from "react";
import { DemoModeBadge } from "@/components/demo-mode-badge";
import { Providers } from "@/components/providers";
import { isFiberDemoMode } from "@/lib/fiber";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "FareFlow — Movement made effortless.",
  description:
    "Fast, verifiable mobility payments and merchant management powered by Fiber Network.",
};

async function DemoBadgeGate() {
  if (!isFiberDemoMode()) {
    return null;
  }
  return <DemoModeBadge />;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={cn(
        "h-full scroll-smooth antialiased font-sans",
        inter.variable,
        geistMono.variable
      )}
    >
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
        <Suspense fallback={null}>
          <DemoBadgeGate />
        </Suspense>
      </body>
    </html>
  );
}
