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

async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentSession();

  if (!session) {
    return <>{children}</>;
  }

  return (
    <AppShell
      userDisplayName={session.displayName}
      isAdmin={session.isAdmin}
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
      <body className="font-sans antialiased">
        <Suspense
          fallback={
            <div className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500">
              Loading Survivor Pool...
            </div>
          }
        >
          <AuthenticatedLayout>{children}</AuthenticatedLayout>
        </Suspense>
      </body>
    </html>
  );
}