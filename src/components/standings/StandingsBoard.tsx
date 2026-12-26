"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  EyeOff,
  Flame,
  Lock,
  Minus,
  Skull,
  Wrench,
  X,
} from "lucide-react";
import { getContrastTextColor } from "@/lib/utils/colors";

export interface StandingsRowItem {
  userId: string;
  displayName: string;
  rank: number;
  prevRank: number;
  totalPoints: number;
  lastEpisodePoints: number;
  openSlotsCount: number;
  totalSlotsCount: number;
  remainingPowerPct: number;
}

export interface PlayerSlotBreakdown {
  slotNumber: number;
  multiplier: number;
  status: "active" | "exited_this_ep" | "locked" | "empty";
  castawayName: string | null;
  tribeName: string | null;
  tribeColor: string | null;
  rawPoints: number;
  weightedPoints: number;
  exitEpisodeNumber: number | null;
  exitType: string | null;
}

export interface PlayerManualAdjustment {
  id: string;
  label: string;
  points: number;
}

export interface PlayerEpisodeBreakdown {
  episodeNumber: number;
  episodeTitle: string | null;
  castawayWeightedPoints: number;
  manualAdjustmentPoints: number;
  episodePoints: number;
  isInherited: boolean;
  slots: PlayerSlotBreakdown[];
  manualAdjustments: PlayerManualAdjustment[];
}

interface StandingsBoardProps {
  seasonName: string;
  currentUserId: string;
  effectiveEpisodeCap: number;
  latestScoredEpisode: number;
  spoilerShieldActive: boolean;
  standings: StandingsRowItem[];
  breakdownsByUserId: Record<string, PlayerEpisodeBreakdown[]>;
}

const EXIT_LABELS: Record<string, string> = {
  voted_out: "Voted Out",
  medevac: "Medevac",
  quit: "Quit",
  fire_making_loss: "Fire Loss",
  ejected: "Ejected",
  removed: "Removed",
};

export function StandingsBoard({
  seasonName,
  currentUserId,
  effectiveEpisodeCap,
  latestScoredEpisode,
  spoilerShieldActive,
  standings,
  breakdownsByUserId,
}: StandingsBoardProps) {
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [selectedEpNum, setSelectedEpNum] = useState<number>(effectiveEpisodeCap);

  const selectedPlayer = useMemo(
    () => standings.find((row) => row.userId === selectedUserId) ?? null,
    [standings, selectedUserId]
  );

  const playerEpisodes = useMemo(
    () => (selectedUserId ? breakdownsByUserId[selectedUserId] ?? [] : []),
    [breakdownsByUserId, selectedUserId]
  );

  // Keep selected episode valid whenever Spoiler Shield cap changes or user switches players
  const activeEpisodeBreakdown = useMemo(() => {
    if (playerEpisodes.length === 0) return null;
    return (
      playerEpisodes.find((ep) => ep.episodeNumber === selectedEpNum) ??
      playerEpisodes[playerEpisodes.length - 1]
    );
  }, [playerEpisodes, selectedEpNum]);

  useEffect(() => {
    setSelectedEpNum(effectiveEpisodeCap);
  }, [effectiveEpisodeCap]);

  // Close sheet on Escape
  useEffect(() => {
    if (!selectedPlayer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedUserId(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selectedPlayer]);

  const isShieldHidingEpisodes =
    spoilerShieldActive && effectiveEpisodeCap < latestScoredEpisode;

  const openPlayerSheet = (userId: string) => {
    setSelectedUserId(userId);
    const eps = breakdownsByUserId[userId] ?? [];
    if (eps.length > 0) {
      setSelectedEpNum(eps[eps.length - 1].episodeNumber);
    }
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Standings
          </h1>
          <p className="text-sm text-slate-500">
            {seasonName} ·{" "}
            {effectiveEpisodeCap === 0
              ? "Pre-Premiere"
              : `Through Ep ${effectiveEpisodeCap}`}
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold shrink-0 ${
            isShieldHidingEpisodes
              ? "border border-indigo-200 bg-indigo-50 text-indigo-800"
              : "bg-amber-50 text-amber-700"
          }`}
        >
          {isShieldHidingEpisodes ? (
            <>
              <EyeOff className="h-3.5 w-3.5" />
              Shielded (Ep {effectiveEpisodeCap})
            </>
          ) : (
            <>
              <Flame className="h-3.5 w-3.5" />
              Live Ledger
            </>
          )}
        </span>
      </div>

      {/* Interactive Leaderboard List */}
      {standings.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          No active players found for this season yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <ul className="divide-y divide-slate-100">
            {standings.map((row) => {
              const rankDelta = row.prevRank - row.rank;
              const isMe = row.userId === currentUserId;

              return (
                <li key={row.userId}>
                  <button
                    type="button"
                    onClick={() => openPlayerSheet(row.userId)}
                    style={{ touchAction: "manipulation" }}
                    className={`group flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 ${
                      isMe
                        ? "bg-amber-50/50 hover:bg-amber-50"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex w-7 flex-col items-center shrink-0">
                        <span className="text-base font-bold text-slate-900 tabular-nums">
                          {row.rank}
                        </span>
                        <span className="flex items-center text-[10px] font-medium">
                          {rankDelta > 0 ? (
                            <span className="inline-flex items-center text-emerald-600">
                              <ArrowUpRight className="h-3 w-3" />
                              {rankDelta}
                            </span>
                          ) : rankDelta < 0 ? (
                            <span className="inline-flex items-center text-rose-600">
                              <ArrowDownRight className="h-3 w-3" />
                              {Math.abs(rankDelta)}
                            </span>
                          ) : (
                            <Minus className="h-3 w-3 text-slate-400" />
                          )}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">
                          {row.displayName}
                          {isMe && (
                            <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              You
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">
                          {row.openSlotsCount}/{row.totalSlotsCount} slots open ·{" "}
                          <span
                            className={
                              row.remainingPowerPct < 85
                                ? "font-medium text-rose-600"
                                : "font-medium text-emerald-700"
                            }
                          >
                            {row.remainingPowerPct.toFixed(1)}% power
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p className="text-base font-bold text-slate-900 tabular-nums">
                          {row.totalPoints.toFixed(1)}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          +{row.lastEpisodePoints.toFixed(1)} last ep
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="text-center text-xs text-slate-400">
        Tap any player to inspect their board, multipliers, and episode scores.
      </p>

      {/* Player Breakdown Drawer (Bottom Sheet < md, Side Sheet md+) */}
      {selectedPlayer && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="player-breakdown-title"
        >
          {/* Backdrop */}
          <div
            onClick={() => setSelectedUserId(null)}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
          />

          {/* Drawer Panel */}
          <div className="relative z-10 flex max-h-[88dvh] w-full flex-col rounded-t-2xl bg-white shadow-2xl md:h-full md:max-h-none md:max-w-lg md:rounded-none md:rounded-l-2xl">
            {/* Mobile Drag Handle */}
            <div className="flex justify-center pt-2.5 pb-1 md:hidden">
              <span className="h-1 w-10 rounded-full bg-slate-300" />
            </div>

            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-slate-900 px-1.5 text-xs font-bold text-white tabular-nums">
                    #{selectedPlayer.rank}
                  </span>
                  <h2
                    id="player-breakdown-title"
                    className="truncate text-lg font-bold text-slate-900"
                  >
                    {selectedPlayer.displayName}
                  </h2>
                  {selectedPlayer.userId === currentUserId && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                      You
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {selectedPlayer.totalPoints.toFixed(1)} pts total ·{" "}
                  {selectedPlayer.openSlotsCount}/{selectedPlayer.totalSlotsCount}{" "}
                  open slots · {selectedPlayer.remainingPowerPct.toFixed(1)}%
                  power
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedUserId(null)}
                aria-label="Close player breakdown"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
              {/* Remaining Power Bar */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Remaining Multiplier Power</span>
                  <span className="tabular-nums">
                    {selectedPlayer.remainingPowerPct.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full transition-all ${
                      selectedPlayer.remainingPowerPct >= 85
                        ? "bg-emerald-500"
                        : selectedPlayer.remainingPowerPct >= 70
                        ? "bg-amber-500"
                        : "bg-rose-500"
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(0, selectedPlayer.remainingPowerPct)
                      )}%`,
                    }}
                  />
                </div>
              </div>

              {/* Episode Selector Strip */}
              {playerEpisodes.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  {effectiveEpisodeCap === 0
                    ? "Episode breakdowns are hidden while Spoiler Shield is set before Episode 1."
                    : "No scored episode snapshots available yet."}
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Scored Episodes (Tap to Inspect Board)
                    </p>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {playerEpisodes.map((ep) => {
                        const isSelected =
                          activeEpisodeBreakdown?.episodeNumber ===
                          ep.episodeNumber;
                        return (
                          <button
                            key={ep.episodeNumber}
                            type="button"
                            onClick={() => setSelectedEpNum(ep.episodeNumber)}
                            style={{ touchAction: "manipulation" }}
                            className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-3 py-1.5 text-center transition-colors shrink-0 ${
                              isSelected
                                ? "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <span className="text-[11px] font-semibold leading-tight">
                              Ep {ep.episodeNumber}
                            </span>
                            <span
                              className={`text-xs font-bold tabular-nums leading-tight ${
                                isSelected
                                  ? "text-amber-300"
                                  : "text-emerald-700"
                              }`}
                            >
                              +{ep.episodePoints.toFixed(1)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Selected Episode Lineup Breakdown */}
                  {activeEpisodeBreakdown && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-900 px-3.5 py-2.5 text-white">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold">
                            Episode {activeEpisodeBreakdown.episodeNumber}
                            {activeEpisodeBreakdown.episodeTitle
                              ? `: ${activeEpisodeBreakdown.episodeTitle}`
                              : ""}
                          </p>
                          <p className="text-[11px] text-slate-300">
                            {activeEpisodeBreakdown.isInherited
                              ? "Carried over from prior lineup"
                              : "Submitted lineup snapshot"}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-lg font-bold tabular-nums text-amber-300">
                            +{activeEpisodeBreakdown.episodePoints.toFixed(1)}
                          </p>
                          <p className="text-[10px] text-slate-300">
                            ep total
                          </p>
                        </div>
                      </div>

                      {/* Slot-by-Slot Table */}
                      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
                        {activeEpisodeBreakdown.slots.map((slot) => {
                          const isLocked = slot.status === "locked";
                          const exitedNow = slot.status === "exited_this_ep";
                          const tribeBg = slot.tribeColor ?? "#64748b";
                          const tribeFg = getContrastTextColor(tribeBg);

                          return (
                            <li
                              key={slot.slotNumber}
                              className={`flex items-center justify-between gap-2.5 px-3 py-2.5 ${
                                isLocked
                                  ? "bg-slate-50/90 opacity-70"
                                  : exitedNow
                                  ? "bg-rose-50/50"
                                  : ""
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                {/* Slot # + Multiplier Badge */}
                                <div className="flex w-11 flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50 py-1 shrink-0 tabular-nums">
                                  <span className="text-[11px] font-bold leading-none text-slate-800">
                                    #{slot.slotNumber}
                                  </span>
                                  <span className="mt-0.5 text-[10px] font-semibold leading-none text-slate-500">
                                    {slot.multiplier.toFixed(1)}x
                                  </span>
                                </div>

                                {/* Castaway & Status */}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    {isLocked && (
                                      <Lock className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                                    )}
                                    {exitedNow && (
                                      <Skull className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                                    )}
                                    <p
                                      className={`truncate text-sm font-semibold ${
                                        isLocked
                                          ? "text-slate-500 line-through"
                                          : "text-slate-900"
                                      }`}
                                    >
                                      {slot.castawayName ?? "Unassigned"}
                                    </p>
                                  </div>

                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                    {slot.tribeName && !isLocked && (
                                      <span
                                        className="inline-flex items-center rounded-full px-1.5 py-0.25 text-[10px] font-semibold leading-tight"
                                        style={{
                                          backgroundColor: tribeBg,
                                          color: tribeFg,
                                        }}
                                      >
                                        {slot.tribeName}
                                      </span>
                                    )}

                                    {isLocked && (
                                      <span className="text-[11px] font-medium text-rose-700">
                                        Locked · Out Ep{" "}
                                        {slot.exitEpisodeNumber ?? "?"} (
                                        {EXIT_LABELS[slot.exitType ?? ""] ??
                                          "Eliminated"}
                                        )
                                      </span>
                                    )}

                                    {exitedNow && (
                                      <span className="text-[11px] font-semibold text-rose-700">
                                        Exited Ep {slot.exitEpisodeNumber} ·
                                        Locks next ep
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Points Column */}
                              <div className="text-right shrink-0 tabular-nums">
                                {isLocked ? (
                                  <span className="text-xs font-semibold text-slate-400">
                                    0.0
                                  </span>
                                ) : (
                                  <>
                                    <p
                                      className={`text-sm font-bold ${
                                        slot.weightedPoints > 0
                                          ? "text-emerald-700"
                                          : slot.weightedPoints < 0
                                          ? "text-rose-700"
                                          : "text-slate-500"
                                      }`}
                                    >
                                      {slot.weightedPoints > 0 ? "+" : ""}
                                      {slot.weightedPoints.toFixed(1)}
                                    </p>
                                    <p className="text-[10px] text-slate-400">
                                      {slot.rawPoints.toFixed(1)} raw
                                    </p>
                                  </>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>

                      {/* Direct Player Manual Adjustments (if any) */}
                      {activeEpisodeBreakdown.manualAdjustments.length > 0 && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                            <Wrench className="h-3.5 w-3.5" />
                            Commissioner Adjustments
                          </p>
                          <ul className="space-y-1">
                            {activeEpisodeBreakdown.manualAdjustments.map(
                              (adj) => (
                                <li
                                  key={adj.id}
                                  className="flex items-center justify-between gap-2 text-xs"
                                >
                                  <span className="text-slate-700">
                                    {adj.label}
                                  </span>
                                  <span
                                    className={`font-bold tabular-nums ${
                                      adj.points >= 0
                                        ? "text-emerald-700"
                                        : "text-rose-700"
                                    }`}
                                  >
                                    {adj.points > 0 ? "+" : ""}
                                    {adj.points.toFixed(1)}
                                  </span>
                                </li>
                              )
                            )}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}