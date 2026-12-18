"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Flame,
  KeyRound,
  Lock,
  Plus,
  Send,
  Skull,
  Trash2,
  Users,
  Wrench,
} from "lucide-react";
import {
  generateAdminMagicLink,
  postIndividualScoreEvents,
  postManualAdjustment,
  postTribeScoreEvent,
  recordCastawayExits,
  updateEpisodeState,
  voidCastawayExit,
  voidScoreEvent,
} from "@/app/admin/actions";

export interface AdminEpisode {
  id: string;
  episodeNumber: number;
  title: string | null;
  status: "draft" | "open" | "locked" | "scored";
  editsEnabled: boolean;
  lockAt: string;
}

export interface AdminTribe {
  id: string;
  name: string;
  colorHex: string;
  status: string;
  memberIds: string[];
}

export interface AdminCastaway {
  id: string;
  name: string;
  lastName: string | null;
  tribeName: string | null;
  tribeColor: string | null;
  eliminatedBeforeEpisode: boolean;
  exitedThisEpisode: boolean;
}

export interface AdminRubricItem {
  id: string;
  label: string;
  defaultPoints: number;
  scope: "tribe" | "individual" | "both";
  category: "challenge" | "survival" | "twist" | "manual";
}

export interface AdminPlayer {
  id: string;
  displayName: string;
  email: string;
  role: string;
  submittedForEpisode: boolean;
}

export interface LedgerEntry {
  key: string;
  kind: "score" | "exit";
  eventId?: string;
  batchId?: string | null;
  exitId?: string;
  label: string;
  detail: string;
  points: number | null;
  createdAt: string;
}

interface AdminConsoleProps {
  seasonId: string;
  seasonName: string;
  episodes: AdminEpisode[];
  selectedEpisode: AdminEpisode;
  tribes: AdminTribe[];
  castaways: AdminCastaway[];
  rubric: AdminRubricItem[];
  players: AdminPlayer[];
  ledger: LedgerEntry[];
}

const EXIT_OPTIONS = [
  { value: "voted_out", label: "Voted Out" },
  { value: "medevac", label: "Medevac" },
  { value: "quit", label: "Quit" },
  { value: "fire_making_loss", label: "Fire Making Loss" },
  { value: "ejected", label: "Ejected" },
  { value: "removed", label: "Removed" },
] as const;

export function AdminConsole({
  seasonId,
  seasonName,
  episodes,
  selectedEpisode,
  tribes,
  castaways,
  rubric,
  players,
  ledger,
}: AdminConsoleProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [sectionTab, setSectionTab] = useState<"scoring" | "players">("scoring");
  const [scoringTab, setScoringTab] = useState<"tribe" | "individual">("tribe");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Tribe scoring state
  const activeTribes = useMemo(
    () => tribes.filter((t) => t.status === "active"),
    [tribes]
  );
  const tribeRubric = useMemo(
    () => rubric.filter((r) => r.scope === "tribe" || r.scope === "both"),
    [rubric]
  );
  const [selectedTribeId, setSelectedTribeId] = useState<string>(
    activeTribes[0]?.id ?? ""
  );
  const [selectedTribeRubricId, setSelectedTribeRubricId] = useState<string>(
    tribeRubric[0]?.id ?? ""
  );
  const [sitOutIds, setSitOutIds] = useState<Set<string>>(new Set());

  // Individual scoring & exits state
  const individualRubric = useMemo(
    () => rubric.filter((r) => r.scope === "individual" || r.scope === "both"),
    [rubric]
  );
  const livingCastaways = useMemo(
    () => castaways.filter((c) => !c.eliminatedBeforeEpisode),
    [castaways]
  );
  const [selectedCastawayIds, setSelectedCastawayIds] = useState<Set<string>>(
    new Set()
  );
  const [selectedIndRubricId, setSelectedIndRubricId] = useState<string>(
    individualRubric[0]?.id ?? ""
  );
  const [exitType, setExitType] =
    useState<(typeof EXIT_OPTIONS)[number]["value"]>("voted_out");

  // Escape Hatch state (collapsed by default)
  const [escapeOpen, setEscapeOpen] = useState(false);
  const [manualTargetType, setManualTargetType] = useState<
    "castaway" | "tribe" | "user"
  >("castaway");
  const [manualTargetId, setManualTargetId] = useState<string>(
    livingCastaways[0]?.id ?? ""
  );
  const [manualPoints, setManualPoints] = useState<string>("2");
  const [manualLabel, setManualLabel] = useState<string>("");

  // Magic link copy feedback state
  const [generatedLinks, setGeneratedLinks] = useState<Record<string, string>>(
    {}
  );
  const [copiedUserId, setCopiedUserId] = useState<string | null>(null);

  const castawayById = useMemo(
    () => Object.fromEntries(castaways.map((c) => [c.id, c])),
    [castaways]
  );

  const activeTribe = activeTribes.find((t) => t.id === selectedTribeId);
  const activeTribeMembers = useMemo(() => {
    if (!activeTribe) return [];
    return activeTribe.memberIds
      .map((id) => castawayById[id])
      .filter((c): c is AdminCastaway => Boolean(c && !c.eliminatedBeforeEpisode));
  }, [activeTribe, castawayById]);

  const runAction = (fn: () => Promise<{ ok: boolean; message: string }>, onSuccess?: () => void) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await fn();
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      if (res.ok) {
        onSuccess?.();
        router.refresh();
      }
    });
  };

  const handleEpisodeChange = (episodeNumber: string) => {
    setSitOutIds(new Set());
    setSelectedCastawayIds(new Set());
    router.push(`/admin?episode=${episodeNumber}`);
  };

  const toggleSitOut = (castawayId: string) => {
    setSitOutIds((prev) => {
      const next = new Set(prev);
      if (next.has(castawayId)) next.delete(castawayId);
      else next.add(castawayId);
      return next;
    });
  };

  const toggleCastawaySelection = (castawayId: string) => {
    setSelectedCastawayIds((prev) => {
      const next = new Set(prev);
      if (next.has(castawayId)) next.delete(castawayId);
      else next.add(castawayId);
      return next;
    });
  };

  const selectAllSurvivors = () => {
    const survivorIds = livingCastaways
      .filter((c) => !c.exitedThisEpisode)
      .map((c) => c.id);
    setSelectedCastawayIds(new Set(survivorIds));
  };

  const handleTribeScoreSubmit = () => {
    const preset = tribeRubric.find((r) => r.id === selectedTribeRubricId);
    if (!activeTribe || !preset) return;
    const sitOutNames = activeTribeMembers
      .filter((m) => sitOutIds.has(m.id))
      .map((m) => m.name);
    const label =
      sitOutNames.length > 0
        ? `${preset.label} (${activeTribe.name}, sit-out: ${sitOutNames.join(", ")})`.slice(0, 80)
        : `${preset.label} (${activeTribe.name})`.slice(0, 80);

    runAction(
      () =>
        postTribeScoreEvent({
          seasonId,
          episodeId: selectedEpisode.id,
          tribeId: activeTribe.id,
          rubricId: preset.id,
          category: preset.category,
          points: preset.defaultPoints,
          label,
          excludedCastawayIds: Array.from(sitOutIds),
        }),
      () => setSitOutIds(new Set()) // Always reset sit-out checklist after posting
    );
  };

  const handleIndividualScoreSubmit = () => {
    const preset = individualRubric.find((r) => r.id === selectedIndRubricId);
    if (!preset || selectedCastawayIds.size === 0) return;

    runAction(
      () =>
        postIndividualScoreEvents({
          seasonId,
          episodeId: selectedEpisode.id,
          castawayIds: Array.from(selectedCastawayIds),
          rubricId: preset.id,
          category: preset.category,
          points: preset.defaultPoints,
          label: `${preset.label} (Ep ${selectedEpisode.episodeNumber})`.slice(0, 80),
        }),
      () => setSelectedCastawayIds(new Set())
    );
  };

  const handleRecordExitSubmit = () => {
    if (selectedCastawayIds.size === 0) return;
    runAction(
      () =>
        recordCastawayExits({
          seasonId,
          episodeId: selectedEpisode.id,
          castawayIds: Array.from(selectedCastawayIds),
          exitType,
        }),
      () => setSelectedCastawayIds(new Set())
    );
  };

  const handleManualTargetTypeChange = (type: "castaway" | "tribe" | "user") => {
    setManualTargetType(type);
    if (type === "castaway") setManualTargetId(livingCastaways[0]?.id ?? "");
    if (type === "tribe") setManualTargetId(activeTribes[0]?.id ?? "");
    if (type === "user") setManualTargetId(players[0]?.id ?? "");
  };

  const handleManualSubmit = () => {
    const numericPoints = Number(manualPoints);
    if (!manualTargetId || Number.isNaN(numericPoints) || !manualLabel.trim()) {
      setFeedback({
        type: "error",
        text: "Enter a target, valid number of points, and short public label.",
      });
      return;
    }
    runAction(
      () =>
        postManualAdjustment({
          seasonId,
          episodeId: selectedEpisode.id,
          targetType: manualTargetType,
          targetId: manualTargetId,
          points: numericPoints,
          label: manualLabel.trim(),
        }),
      () => setManualLabel("")
    );
  };

  const handleMintLink = (player: AdminPlayer) => {
    setFeedback(null);
    startTransition(async () => {
      const res = await generateAdminMagicLink({
        userId: player.id,
        seasonId,
        targetPath: "/board",
      });
      if (res.ok && res.path) {
        const fullUrl = `${window.location.origin}${res.path}`;
        setGeneratedLinks((prev) => ({ ...prev, [player.id]: fullUrl }));
        try {
          await navigator.clipboard.writeText(fullUrl);
          setCopiedUserId(player.id);
          setTimeout(() => setCopiedUserId(null), 2500);
          setFeedback({
            type: "success",
            text: `Copied fresh 24-hour link for ${player.displayName}!`,
          });
        } catch {
          setFeedback({
            type: "success",
            text: `Link generated for ${player.displayName} (copy from box below).`,
          });
        }
      } else {
        setFeedback({ type: "error", text: res.message });
      }
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Header + Episode Picker */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Admin Console
          </h1>
          <p className="text-sm text-slate-500">{seasonName}</p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="admin-episode-select" className="sr-only">
            Select Episode
          </label>
          <select
            id="admin-episode-select"
            value={selectedEpisode.episodeNumber}
            onChange={(e) => handleEpisodeChange(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 shadow-xs"
          >
            {episodes.map((ep) => (
              <option key={ep.id} value={ep.episodeNumber}>
                Ep {ep.episodeNumber} ({ep.status})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Primary Section Tabs */}
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setSectionTab("scoring")}
          className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
            sectionTab === "scoring"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Score Episode {selectedEpisode.episodeNumber}
        </button>
        <button
          type="button"
          onClick={() => setSectionTab("players")}
          className={`min-h-[40px] rounded-lg text-sm font-semibold transition-colors ${
            sectionTab === "players"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          Players &amp; Magic Links
        </button>
      </div>

      {/* Feedback Toast Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {sectionTab === "scoring" ? (
        <div className="space-y-4">
          {/* Episode Status Control Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Episode {selectedEpisode.episodeNumber}
                  {selectedEpisode.title ? `: ${selectedEpisode.title}` : ""}
                </p>
                <p className="text-xs text-slate-500">
                  Status:{" "}
                  <span className="font-semibold uppercase text-slate-800">
                    {selectedEpisode.status}
                  </span>{" "}
                  · Player edits{" "}
                  {selectedEpisode.editsEnabled ? "enabled" : "paused"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedEpisode.status === "open" && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      runAction(() =>
                        updateEpisodeState({
                          episodeId: selectedEpisode.id,
                          status: "locked",
                          editsEnabled: false,
                        })
                      )
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Lock for Live Scoring
                  </button>
                )}

                {selectedEpisode.status !== "scored" ? (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      runAction(() =>
                        updateEpisodeState({
                          episodeId: selectedEpisode.id,
                          status: "scored",
                          editsEnabled: false,
                        })
                      )
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Publish Episode Scores
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() =>
                      runAction(() =>
                        updateEpisodeState({
                          episodeId: selectedEpisode.id,
                          status: "open",
                          editsEnabled: true,
                        })
                      )
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Reopen Episode
                  </button>
                )}
              </div>
            </div>
            {selectedEpisode.status !== "scored" && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                Scores and exits logged right now are visible only to Admins until
                you tap <strong>Publish Episode Scores</strong>.
              </p>
            )}
          </div>

          {/* Fast Weekly Scoring Card (Tribe vs Individual) */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <button
                type="button"
                onClick={() => setScoringTab("tribe")}
                className={`min-h-[40px] rounded-lg px-3.5 text-sm font-semibold ${
                  scoringTab === "tribe"
                    ? "bg-amber-50 text-amber-800"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Tribe Scoring
              </button>
              <button
                type="button"
                onClick={() => setScoringTab("individual")}
                className={`min-h-[40px] rounded-lg px-3.5 text-sm font-semibold ${
                  scoringTab === "individual"
                    ? "bg-amber-50 text-amber-800"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                Individual &amp; Exits
              </button>
            </div>

            {scoringTab === "tribe" ? (
              <div className="space-y-4">
                {/* Tribe Selector Pills */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    1. Pick Winning Tribe
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {activeTribes.map((tribe) => {
                      const active = tribe.id === selectedTribeId;
                      return (
                        <button
                          key={tribe.id}
                          type="button"
                          onClick={() => {
                            setSelectedTribeId(tribe.id);
                            setSitOutIds(new Set());
                          }}
                          className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-3.5 text-sm font-semibold transition-all ${
                            active
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: tribe.colorHex }}
                          />
                          {tribe.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Rubric Preset */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="tribe-rubric"
                    className="block text-xs font-semibold uppercase tracking-wide text-slate-500"
                  >
                    2. Challenge Preset
                  </label>
                  <select
                    id="tribe-rubric"
                    value={selectedTribeRubricId}
                    onChange={(e) => setSelectedTribeRubricId(e.target.value)}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
                  >
                    {tribeRubric.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} ({r.defaultPoints > 0 ? "+" : ""}
                        {r.defaultPoints} pts)
                      </option>
                    ))}
                  </select>
                </div>

                {/* Sit-Out Checklist */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      3. Participants (Uncheck Sit-Outs)
                    </p>
                    {sitOutIds.size > 0 && (
                      <button
                        type="button"
                        onClick={() => setSitOutIds(new Set())}
                        className="text-xs font-semibold text-amber-700 underline"
                      >
                        Reset all checked
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {activeTribeMembers.map((member) => {
                      const included = !sitOutIds.has(member.id);
                      return (
                        <button
                          key={member.id}
                          type="button"
                          onClick={() => toggleSitOut(member.id)}
                          className={`flex min-h-[44px] items-center gap-2 rounded-lg border px-3 text-left text-sm font-medium transition-colors ${
                            included
                              ? "border-emerald-200 bg-emerald-50/70 text-slate-900"
                              : "border-slate-200 bg-slate-100 text-slate-400 line-through"
                          }`}
                        >
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded border shrink-0 ${
                              included
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-slate-300 bg-white"
                            }`}
                          >
                            {included && <Check className="h-3 w-3" />}
                          </span>
                          <span className="truncate">{member.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isPending || !activeTribe || !selectedTribeRubricId}
                  onClick={handleTribeScoreSubmit}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  <Flame className="h-4 w-4" />
                  {isPending ? "Posting..." : "Post Tribe Score"}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Quick Select Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    1. Select Castaways ({selectedCastawayIds.size} selected)
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={selectAllSurvivors}
                      className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-200"
                    >
                      Select All Living
                    </button>
                    {selectedCastawayIds.size > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedCastawayIds(new Set())}
                        className="text-xs font-semibold text-slate-500 underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Castaway Multi-Select Grid */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {livingCastaways.map((c) => {
                    const checked = selectedCastawayIds.has(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleCastawaySelection(c.id)}
                        className={`flex min-h-[44px] items-center justify-between gap-1.5 rounded-lg border px-2.5 text-left text-sm font-medium transition-colors ${
                          checked
                            ? "border-amber-500 bg-amber-50 text-amber-950 ring-1 ring-amber-500"
                            : c.exitedThisEpisode
                              ? "border-rose-200 bg-rose-50/60 text-rose-800"
                              : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{
                              backgroundColor: c.tribeColor ?? "#94a3b8",
                            }}
                          />
                          <span className="truncate">{c.name}</span>
                        </span>
                        {c.exitedThisEpisode && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 shrink-0">
                            OUT
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Action A: Post Individual Score */}
                <div className="grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-[1fr_auto]">
                  <select
                    value={selectedIndRubricId}
                    onChange={(e) => setSelectedIndRubricId(e.target.value)}
                    className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900"
                  >
                    {individualRubric.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} ({r.defaultPoints > 0 ? "+" : ""}
                        {r.defaultPoints} pts)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isPending || selectedCastawayIds.size === 0}
                    onClick={handleIndividualScoreSubmit}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-4 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                    Award Points
                  </button>
                </div>

                {/* Action B: Record Exit */}
                <div className="grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-[1fr_auto]">
                  <select
                    value={exitType}
                    onChange={(e) =>
                      setExitType(
                        e.target.value as (typeof EXIT_OPTIONS)[number]["value"]
                      )
                    }
                    className="h-11 rounded-lg border border-rose-200 bg-rose-50/40 px-3 text-sm font-medium text-slate-900"
                  >
                    {EXIT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        Exit Type: {opt.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={isPending || selectedCastawayIds.size === 0}
                    onClick={handleRecordExitSubmit}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
                  >
                    <Skull className="h-4 w-4" />
                    Record Exit
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Collapsed Escape Hatch Accordion (ADM-ESC-01) */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <button
              type="button"
              onClick={() => setEscapeOpen((o) => !o)}
              className="flex min-h-[48px] w-full items-center justify-between px-4 py-3 text-left"
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Wrench className="h-4 w-4 text-slate-500" />
                Manual Adjustments (Escape Hatch)
              </span>
              <ChevronDown
                className={`h-4 w-4 text-slate-500 transition-transform ${
                  escapeOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {escapeOpen && (
              <div className="space-y-3 border-t border-slate-100 p-4">
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                  {(["castaway", "tribe", "user"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleManualTargetTypeChange(mode)}
                      className={`min-h-[36px] rounded-md text-xs font-semibold capitalize ${
                        manualTargetType === mode
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600"
                      }`}
                    >
                      {mode === "user" ? "Pool Player" : mode}
                    </button>
                  ))}
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <select
                    value={manualTargetId}
                    onChange={(e) => setManualTargetId(e.target.value)}
                    className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900"
                  >
                    {manualTargetType === "castaway" &&
                      livingCastaways.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.lastName ?? ""}
                        </option>
                      ))}
                    {manualTargetType === "tribe" &&
                      activeTribes.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    {manualTargetType === "user" &&
                      players.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName} (Flat Override)
                        </option>
                      ))}
                  </select>

                  <input
                    type="number"
                    step="0.25"
                    value={manualPoints}
                    onChange={(e) => setManualPoints(e.target.value)}
                    placeholder="Points (e.g. 3 or -2)"
                    className="h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
                  />
                </div>

                <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <input
                    type="text"
                    maxLength={80}
                    value={manualLabel}
                    onChange={(e) => setManualLabel(e.target.value)}
                    placeholder="Public label (e.g. Journey Advantage Bonus)"
                    className="h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-900"
                  />
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleManualSubmit}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    Post Adjustment
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Episode Ledger List (Reversible Event Log) */}
          <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
            <div className="border-b border-slate-100 px-4 py-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Episode {selectedEpisode.episodeNumber} Ledger ({ledger.length})
              </h2>
            </div>

            {ledger.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">
                No events or exits recorded for Episode{" "}
                {selectedEpisode.episodeNumber} yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {ledger.map((item) => (
                  <li
                    key={item.key}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.label}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {item.detail}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.kind === "exit" ? (
                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                          EXIT
                        </span>
                      ) : (
                        <span className="text-sm font-bold tabular-nums text-slate-900">
                          {(item.points ?? 0) > 0 ? "+" : ""}
                          {Number(item.points ?? 0).toFixed(1)}
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          runAction(() =>
                            item.kind === "exit"
                              ? voidCastawayExit(item.exitId!)
                              : voidScoreEvent({
                                  eventId: item.eventId,
                                  batchId: item.batchId ?? undefined,
                                })
                          )
                        }
                        aria-label={`Undo ${item.label}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        /* Players & Instant Magic Links Tab */
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Users className="h-4 w-4 text-slate-500" />
              Pool Players ({players.length})
            </h2>
            <span className="text-xs text-slate-500">
              Ep {selectedEpisode.episodeNumber} pick status
            </span>
          </div>

          <ul className="divide-y divide-slate-100">
            {players.map((player) => {
              const linkUrl = generatedLinks[player.id];
              const isCopied = copiedUserId === player.id;
              return (
                <li key={player.id} className="space-y-2 px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {player.displayName}
                        {player.role === "admin" && (
                          <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            Admin
                          </span>
                        )}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {player.email} ·{" "}
                        <span
                          className={
                            player.submittedForEpisode
                              ? "font-medium text-emerald-700"
                              : "text-amber-700"
                          }
                        >
                          {player.submittedForEpisode
                            ? "Submitted Ep picks"
                            : "Carrying over"}
                        </span>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleMintLink(player)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 shrink-0"
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied!
                        </>
                      ) : (
                        <>
                          <KeyRound className="h-3.5 w-3.5 text-amber-600" />
                          Copy Magic Link
                        </>
                      )}
                    </button>
                  </div>

                  {linkUrl && (
                    <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-2">
                      <input
                        type="text"
                        readOnly
                        value={linkUrl}
                        onFocus={(e) => e.currentTarget.select()}
                        className="w-full bg-transparent font-mono text-[11px] text-slate-700 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText(linkUrl)}
                        aria-label="Copy link"
                        className="rounded p-1 text-slate-500 hover:bg-slate-200"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}