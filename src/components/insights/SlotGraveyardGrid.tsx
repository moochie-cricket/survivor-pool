"use client";

import { useMemo, useState } from "react";
import { Flame, Skull } from "lucide-react";
import type { GraveyardRow } from "./types";

interface SlotGraveyardGridProps {
  rows: GraveyardRow[];
  currentUserId: string;
  effectiveEpisodeCap: number;
}

interface UserGraveyardGroup {
  userId: string;
  displayName: string;
  remainingPowerPct: number;
  openSlotsCount: number;
  totalSlotsCount: number;
  slots: GraveyardRow[];
}

const EXIT_SHORT: Record<string, string> = {
  voted_out: "Voted Out",
  medevac: "Medevac",
  quit: "Quit",
  fire_making_loss: "Fire Loss",
  ejected: "Ejected",
  removed: "Removed",
};

export function SlotGraveyardGrid({
  rows,
  currentUserId,
  effectiveEpisodeCap,
}: SlotGraveyardGridProps) {
  const [selectedCell, setSelectedCell] = useState<GraveyardRow | null>(null);

  const users = useMemo<UserGraveyardGroup[]>(() => {
    const map = new Map<string, UserGraveyardGroup>();
    for (const row of rows) {
      let group = map.get(row.userId);
      if (!group) {
        group = {
          userId: row.userId,
          displayName: row.displayName,
          remainingPowerPct: row.remainingPowerPct,
          openSlotsCount: row.openSlotsCount,
          totalSlotsCount: row.totalSlotsCount,
          slots: [],
        };
        map.set(row.userId, group);
      }
      group.slots.push(row);
    }
    return Array.from(map.values());
  }, [rows]);

  if (users.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        No slot data available yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">Slot Graveyard</h2>
          <p className="text-xs text-slate-500">
            Every player&apos;s multiplier grid through Episode{" "}
            {effectiveEpisodeCap}. Tap any snuffed slot for details.
          </p>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded border border-emerald-300 bg-emerald-50" />
            Open Slot
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 rounded border border-rose-300 bg-rose-100" />
            Locked (Dead)
          </span>
        </div>
      </div>

      {/* Selected Snuffed Slot Inspector Banner */}
      {selectedCell && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/80 px-3.5 py-2.5 text-xs text-rose-950">
          <div className="flex items-center gap-2 min-w-0">
            <Skull className="h-4 w-4 text-rose-600 shrink-0" />
            <p className="truncate">
              <span className="font-bold">{selectedCell.displayName}</span> lost{" "}
              <span className="font-bold tabular-nums">
                Slot #{selectedCell.slotNumber} ({selectedCell.multiplier.toFixed(2)}x)
              </span>{" "}
              when{" "}
              <span className="font-bold">
                {selectedCell.lockedCastawayName}
              </span>{" "}
              exited in Ep {selectedCell.lockedInEpisodeNumber} (
              {EXIT_SHORT[selectedCell.exitType ?? ""] ?? "Eliminated"}).
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedCell(null)}
            className="rounded-md bg-white/80 px-2 py-1 text-[11px] font-semibold text-rose-800 hover:bg-white shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Responsive CSS Grid of Player Cards (Zero Horizontal Page Overflow) */}
      <div className="space-y-3">
        {users.map((u) => {
          const isMe = u.userId === currentUserId;
          const powerColor =
            u.remainingPowerPct >= 85
              ? "bg-emerald-500"
              : u.remainingPowerPct >= 70
              ? "bg-amber-500"
              : "bg-rose-500";

          return (
            <section
              key={u.userId}
              className={`rounded-xl border bg-white p-3.5 shadow-xs ${
                isMe ? "border-amber-300 ring-1 ring-amber-200/70" : "border-slate-200"
              }`}
            >
              {/* Player Header + Remaining Power Bar */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate text-sm font-bold text-slate-900">
                    {u.displayName}
                  </span>
                  {isMe && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                      You
                    </span>
                  )}
                  <span className="text-xs text-slate-500 tabular-nums">
                    {u.openSlotsCount}/{u.totalSlotsCount} open
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${powerColor}`}
                      style={{ width: `${Math.min(100, Math.max(0, u.remainingPowerPct))}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold tabular-nums text-slate-800">
                    {u.remainingPowerPct.toFixed(1)}% power
                  </span>
                </div>
              </div>

              {/* Slot Matrix: 6 cols on 360px phones, 9 cols on sm, 18 cols on xl */}
              <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-9 lg:grid-cols-9 xl:grid-cols-18">
                {u.slots.map((slot) => {
                  const isSelected =
                    selectedCell?.userId === slot.userId &&
                    selectedCell?.slotNumber === slot.slotNumber;

                  if (slot.isLocked) {
                    return (
                      <button
                        key={slot.slotNumber}
                        type="button"
                        onClick={() =>
                          setSelectedCell(isSelected ? null : slot)
                        }
                        aria-label={`${u.displayName} Slot ${slot.slotNumber} (${slot.multiplier}x) locked by ${slot.lockedCastawayName} in Episode ${slot.lockedInEpisodeNumber}`}
                        style={{ touchAction: "manipulation" }}
                        className={`flex min-h-[54px] flex-col items-center justify-between rounded-lg border px-1 py-1.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                          isSelected
                            ? "border-rose-500 bg-rose-100 ring-1 ring-rose-400"
                            : "border-rose-200 bg-rose-50/90 hover:bg-rose-100"
                        }`}
                      >
                        <span className="text-[10px] font-bold leading-none text-rose-900 tabular-nums">
                          #{slot.slotNumber}
                        </span>
                        <Skull className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                        <span className="w-full truncate text-[9px] font-semibold leading-tight text-rose-800">
                          {slot.lockedCastawayName ?? "Out"}
                        </span>
                      </button>
                    );
                  }

                  return (
                    <div
                      key={slot.slotNumber}
                      aria-label={`${u.displayName} Slot ${slot.slotNumber} (${slot.multiplier}x) open`}
                      className="flex min-h-[54px] flex-col items-center justify-between rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-1 py-1.5 text-center"
                    >
                      <span className="text-[10px] font-bold leading-none text-slate-700 tabular-nums">
                        #{slot.slotNumber}
                      </span>
                      <Flame className="h-3 w-3 text-emerald-600/80 shrink-0" />
                      <span className="text-[9px] font-semibold leading-tight text-emerald-800 tabular-nums">
                        {slot.multiplier.toFixed(1)}x
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}