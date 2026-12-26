"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  Ban,
  Check,
  Copy,
  KeyRound,
  Share2,
  UserCog,
} from "lucide-react";
import { startImpersonationAction } from "@/app/actions/impersonation";
import {
  mintRescueLinkAction,
  revokeUserLinksAction,
} from "@/app/admin/lifecycle-actions";

export interface GodModePlayer {
  id: string;
  displayName: string;
  email: string;
  role: string;
  submittedForEpisode: boolean;
  lastActiveAt: string | null;
}

interface GodModeRosterPanelProps {
  seasonId: string;
  episodeNumber: number;
  currentAdminId: string;
  players: GodModePlayer[];
}

export function GodModeRosterPanel({
  seasonId,
  episodeNumber,
  currentAdminId,
  players,
}: GodModeRosterPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activePlayerId, setActivePlayerId] = useState<string | null>(null);
  const [generatedLink, setGeneratedLink] = useState<{
    playerName: string;
    url: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleActAs = (player: GodModePlayer) => {
    setFeedback(null);
    setActivePlayerId(player.id);
    startTransition(async () => {
      const res = await startImpersonationAction(player.id);
      if (res.ok) {
        router.push("/board");
        router.refresh();
      } else {
        setFeedback({
          type: "error",
          text: res.message ?? "Could not start impersonation.",
        });
      }
      setActivePlayerId(null);
    });
  };

  const handleCopyRescueLink = (player: GodModePlayer) => {
    setFeedback(null);
    setCopied(false);
    setActivePlayerId(player.id);
    startTransition(async () => {
      const res = await mintRescueLinkAction({
        seasonId,
        targetUserId: player.id,
        targetPath: "/board",
      });
      if (res.ok && res.url) {
        setGeneratedLink({ playerName: player.displayName, url: res.url });
        try {
          await navigator.clipboard.writeText(res.url);
          setCopied(true);
          setFeedback({
            type: "success",
            text: `Copied 24-hour rescue link for ${player.displayName}!`,
          });
        } catch {
          setFeedback({
            type: "success",
            text: `Generated rescue link for ${player.displayName} below.`,
          });
        }
      } else {
        setFeedback({ type: "error", text: res.message });
      }
      setActivePlayerId(null);
    });
  };

  const handleNativeShare = async () => {
    if (!generatedLink || typeof navigator.share !== "function") return;
    try {
      await navigator.share({
        title: "Survivor Pool Sign-In",
        text: `Hey ${generatedLink.playerName}! Tap this link to open your Survivor Pool board (no password needed):`,
        url: generatedLink.url,
      });
    } catch {
      // User dismissed native share sheet
    }
  };

  const handleRevoke = (player: GodModePlayer) => {
    setFeedback(null);
    setActivePlayerId(player.id);
    startTransition(async () => {
      const res = await revokeUserLinksAction(player.id);
      setFeedback({ type: res.ok ? "success" : "error", text: res.message });
      setActivePlayerId(null);
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">
          God Mode & Rescue Roster
        </h2>
        <p className="text-xs text-slate-500">
          Act as any player to fix their board past lock time, or send a
          one-tap 24-hour rescue link via text.
        </p>
      </div>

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

      {/* Copyable / Shareable Rescue Link Card */}
      {generatedLink && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-amber-950">
              Rescue Link for {generatedLink.playerName} (24h · 1-use)
            </p>
            <button
              type="button"
              onClick={() => setGeneratedLink(null)}
              className="text-xs font-semibold text-amber-800 underline"
            >
              Close
            </button>
          </div>

          <input
            type="text"
            readOnly
            value={generatedLink.url}
            onFocus={(e) => e.currentTarget.select()}
            className="h-9 w-full rounded-lg border border-amber-200 bg-white px-2.5 font-mono text-[11px] text-slate-700"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(generatedLink.url);
                setCopied(true);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Copied" : "Copy URL"}
            </button>

            {typeof navigator !== "undefined" &&
              typeof navigator.share === "function" && (
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-950"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share / Text
                </button>
              )}
          </div>
        </div>
      )}

      {/* Player Roster Cards */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <ul className="divide-y divide-slate-100">
          {players.map((player) => {
            const isSelf = player.id === currentAdminId;
            const busy = isPending && activePlayerId === player.id;
            const lastActiveLabel = player.lastActiveAt
              ? new Intl.DateTimeFormat("en-US", {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                }).format(new Date(player.lastActiveAt))
              : "Never";

            return (
              <li
                key={player.id}
                className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {player.displayName}
                    </p>
                    {isSelf && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        You
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        player.submittedForEpisode
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-800"
                      }`}
                    >
                      {player.submittedForEpisode
                        ? `Ep ${episodeNumber} Submitted`
                        : `Ep ${episodeNumber} Carried Over`}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {player.email} · Last active: {lastActiveLabel}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {!isSelf && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleActAs(player)}
                      style={{ touchAction: "manipulation" }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-600 px-3 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                    >
                      <UserCog className="h-3.5 w-3.5" />
                      Act As
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCopyRescueLink(player)}
                    style={{ touchAction: "manipulation" }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Copy Link
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRevoke(player)}
                    title="Revoke unused magic links"
                    style={{ touchAction: "manipulation" }}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Revoke
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}