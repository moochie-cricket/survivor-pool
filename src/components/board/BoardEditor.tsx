"use client";

import { useMemo, useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  Clock,
  EyeOff,
  Lock,
  RotateCcw,
} from "lucide-react";
import {
  revealThroughEpisode,
  saveBoardLineup,
} from "@/app/board/actions";

export interface BoardCastaway {
  id: string;
  name: string;
  lastName: string | null;
  tribeName: string | null;
  tribeColor: string | null;
}

export interface BoardSlotItem {
  slotNumber: number;
  multiplier: number;
  locked: boolean;
  castawayId: string;
  lockMeta?: {
    episodeNumber: number;
    exitType: string;
  };
}

interface BoardEditorProps {
  seasonId: string;
  seasonName: string;
  seasonTimezone: string;
  episodeId: string;
  episodeNumber: number;
  episodeTitle: string | null;
  lockAt: string;
  canEdit: boolean;
  isInherited: boolean;
  isSpoilerBlocked: boolean;
  latestScoredEpisode: number;
  initialSlots: BoardSlotItem[];
  castawaysById: Record<string, BoardCastaway>;
}

const EXIT_LABELS: Record<string, string> = {
  voted_out: "Voted Out",
  medevac: "Medevac",
  quit: "Quit",
  fire_making_loss: "Fire Making",
  ejected: "Ejected",
  removed: "Removed",
};

export function BoardEditor({
  seasonId,
  seasonName,
  seasonTimezone,
  episodeId,
  episodeNumber,
  episodeTitle,
  lockAt,
  canEdit,
  isInherited: initialIsInherited,
  isSpoilerBlocked,
  latestScoredEpisode,
  initialSlots,
  castawaysById,
}: BoardEditorProps) {
  const initialMap = useMemo(() => {
    const map: Record<number, string> = {};
    for (const s of initialSlots) {
      if (!s.locked) map[s.slotNumber] = s.castawayId;
    }
    return map;
  }, [initialSlots]);

  const openSlotNumbers = useMemo(
    () => initialSlots.filter((s) => !s.locked).map((s) => s.slotNumber),
    [initialSlots]
  );

  const [savedMap, setSavedMap] = useState<Record<number, string>>(initialMap);
  const [draftMap, setDraftMap] = useState<Record<number, string>>(initialMap);
  const [isInherited, setIsInherited] = useState(initialIsInherited);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const hasUnsavedChanges = useMemo(
    () => openSlotNumbers.some((num) => draftMap[num] !== savedMap[num]),
    [openSlotNumbers, draftMap, savedMap]
  );

  const totalWeight = useMemo(
    () => initialSlots.reduce((sum, s) => sum + s.multiplier, 0),
    [initialSlots]
  );
  const openWeight = useMemo(
    () =>
      initialSlots
        .filter((s) => !s.locked)
        .reduce((sum, s) => sum + s.multiplier, 0),
    [initialSlots]
  );
  const remainingPowerPct =
    totalWeight > 0 ? ((openWeight / totalWeight) * 100).toFixed(1) : "0.0";

  const formattedLockTime = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: seasonTimezone,
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      }).format(new Date(lockAt));
    } catch {
      return new Date(lockAt).toUTCString();
    }
  }, [lockAt, seasonTimezone]);

  const swapOpenSlots = (slotA: number, slotB: number) => {
    if (!canEdit || slotA === slotB) return;
    setFeedback(null);
    setDraftMap((prev) => ({
      ...prev,
      [slotA]: prev[slotB],
      [slotB]: prev[slotA],
    }));
  };

  const moveSlot = (slotNumber: number, direction: -1 | 1) => {
    const idx = openSlotNumbers.indexOf(slotNumber);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= openSlotNumbers.length) {
      return;
    }
    setSelectedSlot(null);
    swapOpenSlots(slotNumber, openSlotNumbers[targetIdx]);
  };

  const handleTapSlot = (slotNumber: number) => {
    if (!canEdit) return;
    if (selectedSlot === null) {
      setSelectedSlot(slotNumber);
      return;
    }
    if (selectedSlot === slotNumber) {
      setSelectedSlot(null);
      return;
    }
    swapOpenSlots(selectedSlot, slotNumber);
    setSelectedSlot(null);
  };

  const handleReset = () => {
    setDraftMap(savedMap);
    setSelectedSlot(null);
    setFeedback(null);
  };

  const handleSave = () => {
    setFeedback(null);
    setSelectedSlot(null);
    startTransition(async () => {
      const payload = openSlotNumbers.map((slotNumber) => ({
        slotNumber,
        castawayId: draftMap[slotNumber],
      }));
      const res = await saveBoardLineup({
        seasonId,
        episodeId,
        slots: payload,
      });
      if (res.ok) {
        setSavedMap({ ...draftMap });
        setIsInherited(false);
        setFeedback({ type: "success", text: res.message });
      } else {
        setFeedback({ type: "error", text: res.message });
      }
    });
  };

  const handleRevealForBoard = () => {
    startTransition(async () => {
      await revealThroughEpisode(seasonId, latestScoredEpisode);
    });
  };

  // Guard: Spoiler Shield must reveal prior scored episode before editing upcoming board
  if (isSpoilerBlocked) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            My Board
          </h1>
          <p className="text-sm text-slate-500">{seasonName}</p>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-5 text-center space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
            <EyeOff className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-indigo-950">
            Spoiler Shield is protecting Episode {latestScoredEpisode}
          </h2>
          <p className="text-sm text-indigo-800">
            Setting your Episode {episodeNumber} picks reveals who was
            eliminated in Episode {latestScoredEpisode} and which slots are now
            locked.
          </p>
          <button
            type="button"
            disabled={isPending}
            onClick={handleRevealForBoard}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {isPending
              ? "Revealing..."
              : `Reveal Episode ${latestScoredEpisode} & Open Board`}
          </button>
        </div>
      </div>
    );
  }

  const showStickyBar = canEdit && (hasUnsavedChanges || isInherited);

  return (
    <div className={`space-y-4 ${showStickyBar ? "pb-24 md:pb-20" : ""}`}>
      {/* Header & Episode Status */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              My Board
            </h1>
            <p className="text-sm text-slate-500">
              Ep {episodeNumber}
              {episodeTitle ? `: ${episodeTitle}` : ""} · {seasonName}
            </p>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
              !canEdit
                ? "bg-slate-200 text-slate-700"
                : isInherited
                  ? "bg-amber-50 text-amber-800"
                  : "bg-emerald-50 text-emerald-700"
            }`}
          >
            {!canEdit ? (
              <>
                <Lock className="h-3.5 w-3.5" />
                Locked
              </>
            ) : isInherited ? (
              <>
                <Clock className="h-3.5 w-3.5" />
                Carried Over
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" />
                Saved for Ep {episodeNumber}
              </>
            )}
          </span>
        </div>

        {/* Metrics & Lock Time Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600 shadow-xs">
          <span>
            <strong className="text-slate-900">
              {openSlotNumbers.length}/{initialSlots.length}
            </strong>{" "}
            slots open ·{" "}
            <strong className="text-slate-900">{remainingPowerPct}%</strong>{" "}
            power
          </span>
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            {canEdit ? `Locks ${formattedLockTime}` : `Locked ${formattedLockTime}`}
          </span>
        </div>
      </div>

      {/* Inline Instructions / Tap-to-Swap Prompt */}
      {canEdit && (
        <div
          className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
            selectedSlot !== null
              ? "border border-amber-300 bg-amber-50 text-amber-900"
              : "bg-slate-100 text-slate-600"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
            {selectedSlot !== null
              ? `Slot #${selectedSlot} selected — tap any other open slot to swap.`
              : "Tap any two open slots to swap, or use arrows (arrows skip locked slots)."}
          </span>
          {selectedSlot !== null && (
            <button
              type="button"
              onClick={() => setSelectedSlot(null)}
              className="font-semibold text-amber-800 underline shrink-0"
            >
              Cancel
            </button>
          )}
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-3.5 py-2.5 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Ranking Slots List */}
      <ol className="space-y-2">
        {initialSlots.map((slot) => {
          const castawayId = slot.locked
            ? slot.castawayId
            : draftMap[slot.slotNumber];
          const castaway = castawaysById[castawayId];
          const fullName = castaway
            ? [castaway.name, castaway.lastName].filter(Boolean).join(" ")
            : "Unknown";

          if (slot.locked) {
            const exitLabel =
              EXIT_LABELS[slot.lockMeta?.exitType ?? ""] ?? "Eliminated";
            return (
              <li
                key={slot.slotNumber}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-100/90 px-3 py-2.5 opacity-80"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex w-11 flex-col items-center rounded-lg bg-slate-200/80 py-1 text-slate-500 shrink-0">
                    <span className="text-xs font-bold tabular-nums">
                      #{slot.slotNumber}
                    </span>
                    <span className="text-[10px] font-medium tabular-nums line-through">
                      {slot.multiplier.toFixed(2)}x
                    </span>
                  </div>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-600 line-through">
                      {fullName}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500">
                      Locked · Ep {slot.lockMeta?.episodeNumber ?? "?"} ·{" "}
                      {exitLabel}
                    </p>
                  </div>
                </div>

                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-200 text-slate-500 shrink-0">
                  <Lock className="h-4 w-4" aria-label="Slot permanently locked" />
                </div>
              </li>
            );
          }

          const openIdx = openSlotNumbers.indexOf(slot.slotNumber);
          const isFirstOpen = openIdx === 0;
          const isLastOpen = openIdx === openSlotNumbers.length - 1;
          const isSelected = selectedSlot === slot.slotNumber;
          const isModified = draftMap[slot.slotNumber] !== savedMap[slot.slotNumber];

          return (
            <li
              key={slot.slotNumber}
              className={`flex items-center justify-between gap-2 rounded-xl border bg-white px-2.5 py-2 shadow-xs transition-all ${
                isSelected
                  ? "border-amber-500 ring-2 ring-amber-400/50 bg-amber-50/40"
                  : isModified
                    ? "border-amber-300 bg-amber-50/20"
                    : "border-slate-200"
              }`}
            >
              {/* Tap-to-Swap Main Area */}
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => handleTapSlot(slot.slotNumber)}
                className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left disabled:cursor-default focus-visible:outline-none"
              >
                <div
                  className={`flex w-11 flex-col items-center rounded-lg py-1 shrink-0 ${
                    isSelected
                      ? "bg-amber-600 text-white"
                      : "bg-slate-900 text-white"
                  }`}
                >
                  <span className="text-xs font-bold tabular-nums">
                    #{slot.slotNumber}
                  </span>
                  <span className="text-[10px] font-medium tabular-nums opacity-85">
                    {slot.multiplier.toFixed(2)}x
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {fullName}
                  </p>
                  {castaway?.tribeName && (
                    <span className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: castaway.tribeColor ?? "#64748b",
                        }}
                      />
                      {castaway.tribeName}
                    </span>
                  )}
                </div>
              </button>

              {/* Up / Down Controls (44x44px touch targets; skip locked slots) */}
              {canEdit && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={isFirstOpen || isPending}
                    onClick={() => moveSlot(slot.slotNumber, -1)}
                    aria-label={`Move ${fullName} up`}
                    className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={isLastOpen || isPending}
                    onClick={() => moveSlot(slot.slotNumber, 1)}
                    aria-label={`Move ${fullName} down`}
                    className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-30"
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {/* Sticky Save / Reset Action Bar */}
      {showStickyBar && (
        <div className="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] z-20 border-t border-slate-200 bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur md:bottom-0 lg:left-60">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 lg:max-w-6xl">
            <p className="truncate text-xs font-medium text-slate-600">
              {hasUnsavedChanges
                ? "Unsaved changes"
                : `Carrying over prior board for Ep ${episodeNumber}`}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              {hasUnsavedChanges && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleReset}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reset
                </button>
              )}
              <button
                type="button"
                disabled={isPending}
                onClick={handleSave}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white shadow-xs hover:bg-amber-700 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {isPending
                  ? "Saving..."
                  : hasUnsavedChanges
                    ? "Save Picks"
                    : "Confirm Carry-Over"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}