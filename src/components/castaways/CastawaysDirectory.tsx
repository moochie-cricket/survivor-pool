"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Award,
  ChevronRight,
  EyeOff,
  Flame,
  Search,
  Shield,
  Skull,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { getContrastTextColor } from "@/lib/utils/colors";

export interface CastawayTribeOption {
  id: string;
  name: string;
  colorHex: string;
  status: string;
}

export interface CastawayTribeSpan {
  tribeId: string;
  tribeName: string;
  tribeColor: string;
  startEpisode: number;
  endEpisode: number;
}

export interface CastawayScoreLogItem {
  key: string;
  episodeNumber: number;
  label: string;
  category: "challenge" | "survival" | "twist" | "manual";
  points: number;
  source: "individual" | "tribe";
  tribeName: string | null;
}

export interface CastawayDirectoryItem {
  id: string;
  name: string;
  lastName: string | null;
  headshotUrl: string | null;
  status: "active" | "eliminated";
  exitInfo: {
    episodeNumber: number;
    exitType: string;
  } | null;
  currentTribe: {
    id: string;
    name: string;
    colorHex: string;
  } | null;
  tribeHistory: CastawayTribeSpan[];
  totalPoints: number;
  challengePoints: number;
  survivalPoints: number;
  twistPoints: number;
  manualPoints: number;
  mySlotNumber: number | null;
  scoringLog: CastawayScoreLogItem[];
}

interface CastawaysDirectoryProps {
  seasonName: string;
  effectiveEpisodeCap: number;
  latestScoredEpisode: number;
  spoilerShieldActive: boolean;
  tribes: CastawayTribeOption[];
  castaways: CastawayDirectoryItem[];
}

const EXIT_LABELS: Record<string, string> = {
  voted_out: "Voted Out",
  medevac: "Medevac",
  quit: "Quit",
  fire_making_loss: "Fire Making",
  ejected: "Ejected",
  removed: "Removed",
};

const CATEGORY_META: Record<
  CastawayScoreLogItem["category"],
  { label: string; badgeClass: string }
> = {
  challenge: {
    label: "Challenge",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  survival: {
    label: "Survival",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  twist: {
    label: "Twist",
    badgeClass: "bg-purple-50 text-purple-800 border-purple-200",
  },
  manual: {
    label: "Adjustment",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
};

function getInitials(name: string, lastName: string | null): string {
  const first = name.trim()[0] ?? "?";
  const last = lastName?.trim()[0] ?? name.trim()[1] ?? "";
  return `${first}${last}`.toUpperCase();
}

export function CastawaysDirectory({
  seasonName,
  effectiveEpisodeCap,
  latestScoredEpisode,
  spoilerShieldActive,
  tribes,
  castaways,
}: CastawaysDirectoryProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "eliminated">("all");
  const [tribeFilter, setTribeFilter] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"points" | "name" | "status">("points");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selectedCastaway = useMemo(
    () => castaways.find((c) => c.id === selectedId) ?? null,
    [castaways, selectedId]
  );

  // Close sheet on Escape
  useEffect(() => {
    if (!selectedCastaway) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedId(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selectedCastaway]);

  const activeCount = useMemo(
    () => castaways.filter((c) => c.status === "active").length,
    [castaways]
  );
  const eliminatedCount = castaways.length - activeCount;

  const filteredCastaways = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = castaways.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (tribeFilter && c.currentTribe?.id !== tribeFilter) return false;
      if (q) {
        const full = `${c.name} ${c.lastName ?? ""}`.toLowerCase();
        if (!full.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "points") {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        if (a.status !== b.status) return a.status === "active" ? -1 : 1;
        return a.name.localeCompare(b.name);
      }
      if (sortBy === "status") {
        if (a.status !== b.status) return a.status === "active" ? -1 : 1;
        return b.totalPoints - a.totalPoints;
      }
      return a.name.localeCompare(b.name);
    });
  }, [castaways, statusFilter, tribeFilter, sortBy, searchQuery]);

  const isShieldHidingEpisodes =
    spoilerShieldActive && effectiveEpisodeCap < latestScoredEpisode;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Castaways
          </h1>
          <p className="text-sm text-slate-500">
            {seasonName} · {activeCount} Active · {eliminatedCount} Eliminated
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
            isShieldHidingEpisodes
              ? "bg-indigo-50 text-indigo-800 border border-indigo-200"
              : "bg-slate-100 text-slate-700"
          }`}
        >
          {isShieldHidingEpisodes && <EyeOff className="h-3.5 w-3.5" />}
          {effectiveEpisodeCap === 0
            ? "Pre-Premiere"
            : `Through Ep ${effectiveEpisodeCap}`}
        </span>
      </div>

      {/* Sticky Filter & Search Bar */}
      <div className="sticky top-12 z-20 -mx-3 border-b border-slate-200/80 bg-slate-50/95 px-3 py-2.5 backdrop-blur sm:-mx-4 sm:px-4 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8 space-y-2.5">
        {/* Horizontal Chip Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {(
            [
              { key: "all", label: `All (${castaways.length})` },
              { key: "active", label: `Active (${activeCount})` },
              { key: "eliminated", label: `Eliminated (${eliminatedCount})` },
            ] as const
          ).map((chip) => {
            const selected = statusFilter === chip.key && tribeFilter === null;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => {
                  setStatusFilter(chip.key);
                  setTribeFilter(null);
                }}
                style={{ touchAction: "manipulation" }}
                className={`inline-flex min-h-[36px] items-center rounded-full border px-3 text-xs font-semibold transition-colors shrink-0 ${
                  selected
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {chip.label}
              </button>
            );
          })}

          {tribes.length > 0 && (
            <span
              aria-hidden="true"
              className="mx-0.5 h-5 w-px bg-slate-300 shrink-0"
            />
          )}

          {tribes.map((tribe) => {
            const selected = tribeFilter === tribe.id;
            const contrastText = getContrastTextColor(tribe.colorHex);
            return (
              <button
                key={tribe.id}
                type="button"
                onClick={() =>
                  setTribeFilter((prev) => (prev === tribe.id ? null : tribe.id))
                }
                style={{
                  touchAction: "manipulation",
                  backgroundColor: selected ? tribe.colorHex : undefined,
                  color: selected ? contrastText : undefined,
                  borderColor: selected ? tribe.colorHex : undefined,
                }}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors shrink-0 ${
                  selected
                    ? "shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {!selected && (
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: tribe.colorHex }}
                  />
                )}
                {tribe.name}
              </button>
            );
          })}
        </div>

        {/* Search + Sort Row */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search castaway..."
              aria-label="Search castaways"
              className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          <label htmlFor="castaways-sort" className="sr-only">
            Sort castaways
          </label>
          <select
            id="castaways-sort"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as "points" | "name" | "status")
            }
            className="h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 shrink-0 focus:border-amber-500 focus:outline-none"
          >
            <option value="points">Sort: Points</option>
            <option value="status">Sort: Status</option>
            <option value="name">Sort: A–Z</option>
          </select>
        </div>
      </div>

      {/* Responsive Castaway Card Grid */}
      {filteredCastaways.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No castaways match your current filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 min-[440px]:grid-cols-2 lg:grid-cols-3">
          {filteredCastaways.map((c) => {
            const fullName = [c.name, c.lastName].filter(Boolean).join(" ");
            const isEliminated = c.status === "eliminated";
            const tribeColor = c.currentTribe?.colorHex ?? "#64748b";
            const tribeText = getContrastTextColor(tribeColor);
            const exitLabel = c.exitInfo
              ? EXIT_LABELS[c.exitInfo.exitType] ?? "Eliminated"
              : null;

            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedId(c.id)}
                style={{ touchAction: "manipulation" }}
                className={`group flex min-h-[76px] w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                  isEliminated
                    ? "border-slate-200/80 bg-slate-100/80 hover:bg-slate-100"
                    : "border-slate-200 bg-white shadow-xs hover:border-amber-300 hover:shadow-sm"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {/* Avatar with Tribe Ring / Eliminated Overlay */}
                  <div className="relative shrink-0">
                    {c.headshotUrl ? (
                      <img
                        src={c.headshotUrl}
                        alt={fullName}
                        className={`h-12 w-12 rounded-full object-cover ring-2 ring-offset-2 ${
                          isEliminated ? "grayscale opacity-65" : ""
                        }`}
                        style={{
                          boxShadow: `0 0 0 2px #ffffff, 0 0 0 4px ${
                            isEliminated ? "#94a3b8" : tribeColor
                          }`,
                        }}
                      />
                    ) : (
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-full text-sm font-bold ${
                          isEliminated
                            ? "bg-slate-300 text-slate-600"
                            : "bg-slate-900 text-white"
                        }`}
                        style={{
                          boxShadow: `0 0 0 2px #ffffff, 0 0 0 4px ${
                            isEliminated ? "#94a3b8" : tribeColor
                          }`,
                        }}
                      >
                        {getInitials(c.name, c.lastName)}
                      </div>
                    )}

                    {isEliminated && (
                      <span
                        title={`Eliminated Ep ${c.exitInfo?.episodeNumber ?? "?"}`}
                        className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-slate-800 text-white ring-2 ring-white"
                      >
                        <Skull className="h-3 w-3" />
                      </span>
                    )}
                  </div>

                  {/* Name, Tribe Pill & Status */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p
                        className={`truncate text-sm font-semibold ${
                          isEliminated
                            ? "text-slate-500 line-through"
                            : "text-slate-900"
                        }`}
                      >
                        {fullName}
                      </p>
                      {c.mySlotNumber !== null && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200/80 shrink-0 tabular-nums">
                          #{c.mySlotNumber}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {c.currentTribe && (
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold leading-tight ${
                            isEliminated ? "opacity-65" : ""
                          }`}
                          style={{
                            backgroundColor: tribeColor,
                            color: tribeText,
                          }}
                        >
                          {c.currentTribe.name}
                        </span>
                      )}

                      {isEliminated && c.exitInfo ? (
                        <span className="text-[11px] font-medium text-rose-700">
                          Out Ep {c.exitInfo.episodeNumber} · {exitLabel}
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-emerald-700">
                          Active
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Raw Season Points */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <div className="text-right">
                    <p className="text-base font-bold tabular-nums text-slate-900">
                      {c.totalPoints.toFixed(1)}
                    </p>
                    <p className="text-[10px] font-medium text-slate-500">
                      raw pts
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Detail Sheet (Bottom Sheet on mobile < md, Side Sheet on desktop md+) */}
      {selectedCastaway && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="castaway-sheet-title"
        >
          {/* Backdrop */}
          <div
            onClick={() => setSelectedId(null)}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
          />

          {/* Sheet Panel */}
          <div className="relative z-10 flex max-h-[85dvh] w-full flex-col rounded-t-2xl bg-white shadow-2xl md:h-full md:max-h-none md:max-w-md md:rounded-none md:rounded-l-2xl">
            {/* Mobile Drag Handle */}
            <div className="flex justify-center pt-2.5 pb-1 md:hidden">
              <span className="h-1 w-10 rounded-full bg-slate-300" />
            </div>

            {/* Sheet Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-full text-sm font-bold shrink-0 ${
                    selectedCastaway.status === "eliminated"
                      ? "bg-slate-300 text-slate-600"
                      : "bg-slate-900 text-white"
                  }`}
                  style={{
                    boxShadow: `0 0 0 2px #ffffff, 0 0 0 4px ${
                      selectedCastaway.status === "eliminated"
                        ? "#94a3b8"
                        : selectedCastaway.currentTribe?.colorHex ?? "#64748b"
                    }`,
                  }}
                >
                  {selectedCastaway.headshotUrl ? (
                    <img
                      src={selectedCastaway.headshotUrl}
                      alt={selectedCastaway.name}
                      className={`h-12 w-12 rounded-full object-cover ${
                        selectedCastaway.status === "eliminated"
                          ? "grayscale opacity-70"
                          : ""
                      }`}
                    />
                  ) : (
                    getInitials(selectedCastaway.name, selectedCastaway.lastName)
                  )}
                </div>

                <div className="min-w-0">
                  <h2
                    id="castaway-sheet-title"
                    className="truncate text-lg font-bold text-slate-900"
                  >
                    {[selectedCastaway.name, selectedCastaway.lastName]
                      .filter(Boolean)
                      .join(" ")}
                  </h2>
                  <p className="text-xs font-medium text-slate-500">
                    {selectedCastaway.status === "eliminated" &&
                    selectedCastaway.exitInfo
                      ? `Eliminated Ep ${selectedCastaway.exitInfo.episodeNumber} · ${
                          EXIT_LABELS[selectedCastaway.exitInfo.exitType] ??
                          "Eliminated"
                        }`
                      : "Still in the game"}
                    {selectedCastaway.mySlotNumber !== null
                      ? ` · Your Slot #${selectedCastaway.mySlotNumber}`
                      : ""}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close castaway details"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
              {/* Total & Category Breakdown */}
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
                  <span className="text-xs font-medium text-slate-300">
                    Total Raw Points{" "}
                    {effectiveEpisodeCap > 0
                      ? `(Through Ep ${effectiveEpisodeCap})`
                      : "(Pre-Premiere)"}
                  </span>
                  <span className="text-2xl font-bold tabular-nums">
                    {selectedCastaway.totalPoints.toFixed(1)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 p-2.5">
                    <p className="flex items-center gap-1 text-[11px] font-semibold text-amber-800">
                      <Award className="h-3.5 w-3.5" />
                      Challenge
                    </p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900">
                      {selectedCastaway.challengePoints.toFixed(1)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 p-2.5">
                    <p className="flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                      <Flame className="h-3.5 w-3.5" />
                      Survival
                    </p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900">
                      {selectedCastaway.survivalPoints.toFixed(1)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-purple-200/80 bg-purple-50/70 p-2.5">
                    <p className="flex items-center gap-1 text-[11px] font-semibold text-purple-800">
                      <Sparkles className="h-3.5 w-3.5" />
                      Twist
                    </p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900">
                      {selectedCastaway.twistPoints.toFixed(1)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                      <Wrench className="h-3.5 w-3.5" />
                      Manual
                    </p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900">
                      {selectedCastaway.manualPoints.toFixed(1)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Tribe History */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Shield className="h-3.5 w-3.5" />
                  Tribe History
                </h3>
                {selectedCastaway.tribeHistory.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No tribe assignments recorded yet.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedCastaway.tribeHistory.map((span, idx) => (
                      <div
                        key={`${span.tribeId}-${span.startEpisode}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: span.tribeColor }}
                        />
                        <span className="font-semibold">{span.tribeName}</span>
                        <span className="text-slate-500 tabular-nums">
                          {span.startEpisode === span.endEpisode
                            ? `Ep ${span.startEpisode}`
                            : `Ep ${span.startEpisode}–${span.endEpisode}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Episode-by-Episode Scoring Ledger */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Scoring Ledger ({selectedCastaway.scoringLog.length})
                </h3>
                {selectedCastaway.scoringLog.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                    {effectiveEpisodeCap === 0
                      ? "Episode scores are hidden while Spoiler Shield is set before Episode 1."
                      : `No scoring events recorded through Episode ${effectiveEpisodeCap}.`}
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {selectedCastaway.scoringLog.map((ev) => {
                      const cat = CATEGORY_META[ev.category];
                      return (
                        <li
                          key={ev.key}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-900">
                              {ev.label}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                              <span className="font-semibold text-slate-700 tabular-nums">
                                Ep {ev.episodeNumber}
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.25 text-[10px] font-semibold ${cat.badgeClass}`}
                              >
                                {cat.label}
                              </span>
                              {ev.source === "tribe" && ev.tribeName && (
                                <span>via {ev.tribeName}</span>
                              )}
                            </div>
                          </div>

                          <span
                            className={`text-sm font-bold tabular-nums shrink-0 ${
                              ev.points >= 0
                                ? "text-emerald-700"
                                : "text-rose-700"
                            }`}
                          >
                            {ev.points > 0 ? "+" : ""}
                            {ev.points.toFixed(1)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}