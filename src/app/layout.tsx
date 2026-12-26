import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { getCurrentSession } from "@/lib/auth/session";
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

async function AuthenticatedShell({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();

  // Unauthenticated routes (/login, /auth/magic) render cleanly without the app nav chrome
  if (!session) {
    return <>{children}</>;
  }

  return (
    <AppShell
      userDisplayName={session.displayName}
      userEmail={session.email}
      isAdmin={session.isAdmin}
      seasonShortCode={session.activeSeasonShortCode}
      impersonatingName={session.impersonatingDisplayName}
      initialSpoilerShield={session.spoilerShieldEnabled}
      revealedThroughEpisode={session.revealedThroughEpisode}
      latestScoredEpisode={session.latestScoredEpisode}
    >
      {children}
    </AppShell>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={geistSans.variable}>
      <body className="font-sans antialiased bg-slate-50 text-slate-900">
        <Suspense fallback={<div className="min-h-dvh bg-slate-50" />}>
          <AuthenticatedShell>{children}</AuthenticatedShell>
        </Suspense>
      </body>
    </html>
  );
}