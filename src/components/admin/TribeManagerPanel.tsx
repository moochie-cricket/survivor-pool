"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  Archive,
  Check,
  Merge,
  Plus,
  RefreshCw,
  Shield,
} from "lucide-react";
import {
  bulkAssignLivingToTribeAction,
  carryOverTribesAction,
  createTribeAction,
  setTribeStatusAction,
  toggleCastawayTribeAction,
} from "@/app/admin/lifecycle-actions";
import { getContrastTextColor } from "@/lib/utils/colors";

export interface TribeLifecycleItem {
  id: string;
  name: string;
  colorHex: string;
  status: string;
  isMergedTribe: boolean;
  createdEpisodeNumber: number;
  memberIds: string[];
}

export interface TribeLifecycleCastaway {
  id: string;
  name: string;
  lastName: string | null;
  tribeId: string | null;
  tribeName: string | null;
  tribeColor: string | null;
  eliminatedBeforeEpisode: boolean;
}

interface TribeManagerPanelProps {
  seasonId: string;
  episodeId: string;
  episodeNumber: number;
  tribes: TribeLifecycleItem[];
  castaways: TribeLifecycleCastaway[];
}

const SURVIVOR_SWATCHES = [
  "#E11D48", // Crimson
  "#EA580C", // Torch Orange
  "#D97706", // Gold
  "#16A34A", // Jungle Green
  "#0D9488", // Lagoon Teal
  "#2563EB", // Ocean Blue
  "#7C3AED", // Royal Purple
  "#1E293B", // Merge Black/Slate
];

export function TribeManagerPanel({
  seasonId,
  episodeId,
  episodeNumber,
  tribes,
  castaways,
}: TribeManagerPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const activeTribes = useMemo(
    () => tribes.filter((t) => t.status === "active"),
    [tribes]
  );
  const decommissionedTribes = useMemo(
    () => tribes.filter((t) => t.status !== "active"),
    [tribes]
  );

  const [selectedTribeId, setSelectedTribeId] = useState<string>(
    activeTribes[0]?.id ?? ""
  );
  const [cascadeFuture, setCascadeFuture] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Create tribe form state
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(SURVIVOR_SWATCHES[4]);
  const [isMergedTribe, setIsMergedTribe] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const effectiveSelectedId = activeTribes.some((t) => t.id === selectedTribeId)
    ? selectedTribeId
    : activeTribes[0]?.id ?? "";

  const selectedTribe = useMemo(
    () => activeTribes.find((t) => t.id === effectiveSelectedId) ?? null,
    [activeTribes, effectiveSelectedId]
  );

  const livingCastaways = useMemo(
    () => castaways.filter((c) => !c.eliminatedBeforeEpisode),
    [castaways]
  );

  const unassignedLiving = useMemo(
    () => livingCastaways.filter((c) => !c.tribeId),
    [livingCastaways]
  );

  const handleCreateTribe = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createTribeAction({
        seasonId,
        name: newName,
        colorHex: newColor,
        createdEpisodeNumber: episodeNumber,
        isMergedTribe,
      });
      if (res.ok) {
        setNewName("");
        setIsMergedTribe(false);
        setShowCreateForm(false);
        if (res.tribeId) setSelectedTribeId(res.tribeId);
        setFeedback({ type: "success", text: res.message });
        router.refresh();
      } else {
        setFeedback({ type: "error", text: res.message });
      }
    });
  };

  const handleToggleMember = (castaway: TribeLifecycleCastaway) => {
    if (!selectedTribe) return;
    setFeedback(null);
    const alreadyInTribe = castaway.tribeId === selectedTribe.id;

    startTransition(async () => {
      const res = await toggleCastawayTribeAction({
        seasonId,
        episodeId,
        episodeNumber,
        tribeId: selectedTribe.id,
        castawayId: castaway.id,
        assign: !alreadyInTribe,
        cascadeFutureEpisodes: cascadeFuture,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.message });
      }
      router.refresh();
    });
  };

  const handleMergeAllLiving = () => {
    if (!selectedTribe) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await bulkAssignLivingToTribeAction({
        seasonId,
        episodeId,
        episodeNumber,
        tribeId: selectedTribe.id,
        cascadeFutureEpisodes: cascadeFuture,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      router.refresh();
    });
  };

  const handleSetTribeStatus = (
    tribeId: string,
    nextStatus: "active" | "decommissioned"
  ) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await setTribeStatusAction({
        tribeId,
        episodeId,
        nextStatus,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      router.refresh();
    });
  };

  const handleCarryOver = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await carryOverTribesAction({
        seasonId,
        targetEpisodeId: episodeId,
        targetEpisodeNumber: episodeNumber,
      });
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      {/* Header + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Tribe Lifecycle (Episode {episodeNumber})
          </h2>
          <p className="text-xs text-slate-500">
            Manage tribe swaps, merges, and decommissioned buffs without
            affecting prior episodes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {episodeNumber > 1 && (
            <button
              type="button"
              disabled={isPending}
              onClick={handleCarryOver}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Copy Ep {episodeNumber - 1}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            New Tribe
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Create Tribe Drawer */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateTribe}
          className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Create Tribe (Effective Ep {episodeNumber})
            </h3>
            <span
              className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold"
              style={{
                backgroundColor: newColor,
                color: getContrastTextColor(newColor),
              }}
            >
              {newName.trim() || "Preview"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tribe Name
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., NuNami or Merge Tribe"
                className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Buff Color Hex
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  pattern="^#[0-9a-fA-F]{6}$"
                  className="h-10 flex-1 rounded-lg border border-slate-200 px-3 font-mono text-xs focus:border-amber-500 focus:outline-none"
                />
                <input
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(newColor) ? newColor : "#0D9488"}
                  onChange={(e) => setNewColor(e.target.value.toUpperCase())}
                  aria-label="Pick tribe color"
                  className="h-10 w-10 cursor-pointer rounded-lg border border-slate-200 p-0.5"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {SURVIVOR_SWATCHES.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setNewColor(swatch)}
                aria-label={`Select color ${swatch}`}
                className={`h-7 w-7 rounded-full border-2 transition-transform ${
                  newColor.toUpperCase() === swatch
                    ? "scale-110 border-slate-900"
                    : "border-white shadow-xs"
                }`}
                style={{ backgroundColor: swatch }}
              />
            ))}
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isMergedTribe}
              onChange={(e) => setIsMergedTribe(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-amber-600"
            />
            Mark as Merged Tribe
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="min-h-[40px] rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending || !newName.trim()}
              className="min-h-[40px] rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {isPending ? "Creating..." : "Create Tribe"}
            </button>
          </div>
        </form>
      )}

      {/* Unassigned Living Castaways Warning Tray (ADM-TRB-04) */}
      {unassignedLiving.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
            <span>
              Unassigned Living Castaways ({unassignedLiving.length}) — tap any
              name below to add to {selectedTribe?.name ?? "selected tribe"}:
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unassignedLiving.map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={isPending || !selectedTribe}
                onClick={() => handleToggleMember(c)}
                style={{ touchAction: "manipulation" }}
                className="inline-flex min-h-[36px] items-center rounded-full border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-950 hover:bg-amber-100 disabled:opacity-50"
              >
                + {c.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Active Tribe Selector + Tap-to-Assign Grid */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            1. Select Active Tribe
          </p>
          <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={cascadeFuture}
              onChange={(e) => setCascadeFuture(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-amber-600"
            />
            Apply to future unscored episodes too
          </label>
        </div>

        {activeTribes.length === 0 ? (
          <p className="text-xs text-slate-500">
            No active tribes yet. Click New Tribe above to create one.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {activeTribes.map((t) => {
              const selected = t.id === selectedTribe?.id;
              const livingCount = livingCastaways.filter(
                (c) => c.tribeId === t.id
              ).length;
              const fg = getContrastTextColor(t.colorHex);

              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTribeId(t.id)}
                  style={{
                    touchAction: "manipulation",
                    backgroundColor: selected ? t.colorHex : undefined,
                    color: selected ? fg : undefined,
                    borderColor: selected ? t.colorHex : undefined,
                  }}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-all ${
                    selected
                      ? "shadow-sm ring-2 ring-slate-900/20"
                      : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
                  }`}
                >
                  {!selected && (
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: t.colorHex }}
                    />
                  )}
                  <span>{t.name}</span>
                  {t.isMergedTribe && (
                    <span className="rounded bg-black/15 px-1.5 py-0.5 text-[10px]">
                      Merge
                    </span>
                  )}
                  <span className="opacity-80 tabular-nums">({livingCount})</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Selected Tribe Controls & Castaway Roster Chips */}
        {selectedTribe && (
          <div className="space-y-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                2. Tap Living Castaways to Assign to {selectedTribe.name}
              </p>

              <div className="flex items-center gap-2">
                {selectedTribe.isMergedTribe && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleMergeAllLiving}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    <Merge className="h-3.5 w-3.5" />
                    Assign All {livingCastaways.length} Living
                  </button>
                )}

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    handleSetTribeStatus(selectedTribe.id, "decommissioned")
                  }
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                >
                  <Archive className="h-3.5 w-3.5" />
                  Decommission
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {livingCastaways.map((c) => {
                const isOnSelected = c.tribeId === selectedTribe.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={isPending}
                    onClick={() => handleToggleMember(c)}
                    style={{ touchAction: "manipulation" }}
                    className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all disabled:opacity-60 ${
                      isOnSelected
                        ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                        : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold">{c.name}</p>
                      <p
                        className={`truncate text-[10px] font-medium ${
                          isOnSelected ? "text-slate-300" : "text-slate-500"
                        }`}
                      >
                        {c.tribeName ?? "Unassigned"}
                      </p>
                    </div>

                    {isOnSelected ? (
                      <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                    ) : (
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: c.tribeColor ?? "#CBD5E1",
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Decommissioned Tribes Archive */}
      {decommissionedTribes.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Shield className="h-3.5 w-3.5" />
            Decommissioned Tribes (Historical Data Preserved)
          </p>
          <div className="flex flex-wrap gap-2">
            {decommissionedTribes.map((t) => (
              <div
                key={t.id}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full opacity-60"
                  style={{ backgroundColor: t.colorHex }}
                />
                <span className="font-semibold text-slate-600 line-through">
                  {t.name}
                </span>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleSetTribeStatus(t.id, "active")}
                  className="text-[11px] font-semibold text-amber-700 hover:underline"
                >
                  Restore
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}