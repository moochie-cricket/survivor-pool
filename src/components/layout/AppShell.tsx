"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  Eye,
  EyeOff,
  Flame,
  ListOrdered,
  Shield,
  Trophy,
  Users,
} from "lucide-react";
import { NAV_ITEMS, type NavIconKey } from "@/config/navigation";

interface AppShellProps {
  children: React.ReactNode;
  userDisplayName: string;
  isAdmin: boolean;
  impersonatingName?: string | null;
  initialSpoilerShield?: boolean;
  revealedThroughEpisode?: number;
  latestScoredEpisode?: number;
}

function NavIcon({ name, active }: { name: NavIconKey; active: boolean }) {
  const strokeWidth = active ? 2.4 : 1.8;
  const className = "h-5 w-5 shrink-0";
  switch (name) {
    case "trophy":
      return <Trophy className={className} strokeWidth={strokeWidth} />;
    case "list-ordered":
      return <ListOrdered className={className} strokeWidth={strokeWidth} />;
    case "bar-chart":
      return <BarChart3 className={className} strokeWidth={strokeWidth} />;
    case "users":
      return <Users className={className} strokeWidth={strokeWidth} />;
    case "shield":
      return <Shield className={className} strokeWidth={strokeWidth} />;
  }
}

export function AppShell({
  children,
  userDisplayName,
  isAdmin,
  impersonatingName = null,
  initialSpoilerShield = false,
  revealedThroughEpisode = 0,
  latestScoredEpisode = 0,
}: AppShellProps) {
  const pathname = usePathname();
  const [spoilerShield, setSpoilerShield] = useState(initialSpoilerShield);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const initials = userDisplayName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const isRouteActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const hasHiddenEpisode = latestScoredEpisode > revealedThroughEpisode;

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 overflow-x-clip lg:flex">
      {/* Desktop Left Sidebar (lg+) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-60 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white">
        <div className="flex h-12 items-center gap-2 border-b border-slate-200 px-4">
          <Flame className="h-5 w-5 text-amber-600 shrink-0" />
          <span className="font-bold tracking-tight text-slate-900 truncate">
            Survivor Pool
          </span>
        </div>

        <nav aria-label="Primary" className="flex-1 space-y-1 p-3">
          {visibleNav.map((item) => {
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  active
                    ? "bg-amber-50 text-amber-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <NavIcon name={item.icon} active={active} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3">
          <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">
                {userDisplayName}
              </p>
              <p className="text-xs text-slate-500">
                {isAdmin ? "Commissioner" : "Player"}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-h-dvh flex-1 flex-col lg:pl-60">
        {/* Sticky 48px Top Header */}
        <header
          className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur"
          style={{ paddingTop: "env(safe-area-inset-top)" }}
        >
          <div className="flex h-12 items-center justify-between gap-2 px-3 sm:px-4 lg:px-8">
            {/* Left: App Mark (hidden on lg where sidebar shows it) */}
            <Link
              href="/"
              className="flex min-w-0 items-center gap-1.5 font-bold tracking-tight text-slate-900 lg:invisible"
            >
              <Flame className="h-5 w-5 text-amber-600 shrink-0" />
              <span className="truncate text-sm sm:text-base">Survivor</span>
            </Link>

            {/* Center: Tablet Inline Nav (md to lg) */}
            <nav
              aria-label="Tablet navigation"
              className="hidden md:flex lg:hidden items-center gap-1"
            >
              {visibleNav.map((item) => {
                const active = isRouteActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                      active
                        ? "bg-amber-50 text-amber-700"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* Right: Spoiler Shield Toggle + Avatar */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setSpoilerShield((prev) => !prev)}
                aria-pressed={spoilerShield}
                aria-label={
                  spoilerShield
                    ? "Disable Spoiler Shield"
                    : "Enable Spoiler Shield"
                }
                className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  spoilerShield
                    ? "border-indigo-300 bg-indigo-50 text-indigo-800"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {spoilerShield ? (
                  <EyeOff className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Eye className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{spoilerShield ? "Shield ON" : "Shield"}</span>
              </button>

              <div
                title={userDisplayName}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white shrink-0"
              >
                {initials}
              </div>
            </div>
          </div>
        </header>

        {/* Stacked Context Banners (Priority 1: Impersonation, Priority 2: Spoiler Shield) */}
        {impersonatingName && (
          <div className="flex items-center justify-between gap-2 bg-amber-600 px-3 py-2 text-xs font-medium text-white sm:px-4 lg:px-8">
            <span className="truncate">Acting as {impersonatingName}</span>
            <button
              type="button"
              className="rounded bg-white/20 px-2.5 py-1 text-xs font-semibold hover:bg-white/30 shrink-0"
            >
              Exit
            </button>
          </div>
        )}

        {spoilerShield && (
          <div className="flex items-center justify-between gap-2 bg-indigo-950 px-3 py-2 text-xs font-medium text-indigo-100 sm:px-4 lg:px-8">
            <span className="truncate">
              Spoiler Shield ON — showing through Episode{" "}
              {revealedThroughEpisode}
            </span>
            {hasHiddenEpisode && (
              <button
                type="button"
                onClick={() => setSpoilerShield(false)}
                className="rounded bg-indigo-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-400 shrink-0"
              >
                Reveal Ep {revealedThroughEpisode + 1}
              </button>
            )}
          </div>
        )}

        {/* Main Content Area */}
        <main className="mx-auto w-full max-w-3xl flex-1 px-3 pt-4 pb-24 sm:px-4 md:px-6 md:pb-10 lg:max-w-6xl lg:px-8">
          {children}
        </main>
      </div>

      {/* Fixed Mobile Bottom Tab Bar (< 768px) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div
          className={`grid h-14 ${
            visibleNav.length === 5 ? "grid-cols-5" : "grid-cols-4"
          }`}
        >
          {visibleNav.map((item) => {
            const active = isRouteActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 ${
                  active ? "text-amber-600" : "text-slate-500"
                }`}
              >
                {active && (
                  <span className="absolute inset-x-3 top-0 h-0.5 rounded-full bg-amber-600" />
                )}
                <NavIcon name={item.icon} active={active} />
                <span className="leading-none">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}