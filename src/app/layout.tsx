import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { AppShell } from "@/components/layout/AppShell";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Survivor Pool",
  description: "Family Survivor fantasy pool powered by an event-ledger engine.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={geistSans.variable}>
      <body className="font-sans antialiased">
        {/* Temporary mock admin state until One-Tap Magic Link auth is wired */}
        <AppShell
          userDisplayName="Spencer"
          isAdmin={true}
          revealedThroughEpisode={0}
          latestScoredEpisode={0}
        >
          {children}
        </AppShell>
      </body>
    </html>
  );
}