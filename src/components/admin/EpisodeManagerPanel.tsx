"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Calendar, Check, Plus, Save } from "lucide-react";
import {
  createEpisodeAction,
  updateEpisodeAction,
} from "@/app/admin/lifecycle-actions";
import type { AdminEpisode } from "./AdminConsole";

interface EpisodeManagerPanelProps {
  seasonId: string;
  seasonTimezone: string;
  episodes: AdminEpisode[];
}

function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function defaultNextEpisodeLockLocal(episodes: AdminEpisode[]): string {
  const latest = episodes[episodes.length - 1];
  const base = latest ? new Date(latest.lockAt) : new Date();
  if (Number.isNaN(base.getTime())) {
    return toDatetimeLocalValue(new Date().toISOString());
  }
  const next = new Date(base.getTime() + 7 * 24 * 60 * 60 * 1000);
  return toDatetimeLocalValue(next.toISOString());
}

export function EpisodeManagerPanel({
  seasonId,
  seasonTimezone,
  episodes,
}: EpisodeManagerPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const nextEpNumber =
    episodes.length > 0
      ? Math.max(...episodes.map((e) => e.episodeNumber)) + 1
      : 1;

  const [newEpNum, setNewEpNum] = useState(nextEpNumber);
  const [newTitle, setNewTitle] = useState(`Episode ${nextEpNumber}`);
  const [newLockLocal, setNewLockLocal] = useState(() =>
    defaultNextEpisodeLockLocal(episodes)
  );
  const [newStatus, setNewStatus] = useState<AdminEpisode["status"]>("open");
  const [newEditsEnabled, setNewEditsEnabled] = useState(true);
  const [inheritTribes, setInheritTribes] = useState(true);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editLockLocal, setEditLockLocal] = useState("");
  const [editStatus, setEditStatus] = useState<AdminEpisode["status"]>("open");
  const [editEditsEnabled, setEditEditsEnabled] = useState(true);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleCreateEpisode = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const lockDate = new Date(newLockLocal);
    if (Number.isNaN(lockDate.getTime())) {
      setFeedback({ type: "error", text: "Select a valid lock date and time." });
      return;
    }

    startTransition(async () => {
      const res = await createEpisodeAction({
        seasonId,
        episodeNumber: Number(newEpNum),
        title: newTitle,
        lockAtIso: lockDate.toISOString(),
        status: newStatus,
        editsEnabled: newEditsEnabled,
        inheritTribesFromPrevious: inheritTribes,
      });

      if (res.ok) {
        const nextNum = Number(newEpNum) + 1;
        setNewEpNum(nextNum);
        setNewTitle(`Episode ${nextNum}`);
        setFeedback({ type: "success", text: res.message });
        router.refresh();
      } else {
        setFeedback({ type: "error", text: res.message });
      }
    });
  };

  const startEdit = (ep: AdminEpisode) => {
    setEditingId(ep.id);
    setEditTitle(ep.title ?? "");
    setEditLockLocal(toDatetimeLocalValue(ep.lockAt));
    setEditStatus(ep.status);
    setEditEditsEnabled(ep.editsEnabled);
    setFeedback(null);
  };

  const handleSaveEdit = (episodeId: string) => {
    const lockDate = new Date(editLockLocal);
    if (Number.isNaN(lockDate.getTime())) {
      setFeedback({ type: "error", text: "Invalid lock timestamp." });
      return;
    }

    startTransition(async () => {
      const res = await updateEpisodeAction({
        episodeId,
        title: editTitle,
        lockAtIso: lockDate.toISOString(),
        status: editStatus,
        editsEnabled: editEditsEnabled,
      });
      if (res.ok) {
        setEditingId(null);
        setFeedback({ type: "success", text: res.message });
        router.refresh();
      } else {
        setFeedback({ type: "error", text: res.message });
      }
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-slate-900">
          Episode Schedule & Lifecycle
        </h2>
        <p className="text-xs text-slate-500">
          Add weekly episodes (automatically carrying over living tribe rosters)
          or adjust lock deadlines and statuses. Season timezone:{" "}
          {seasonTimezone}.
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

      {/* Create Next Episode Card */}
      <form
        onSubmit={handleCreateEpisode}
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
      >
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
          <Plus className="h-4 w-4 text-amber-600" />
          Add Episode
        </h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Episode #
            </label>
            <input
              type="number"
              min={1}
              max={40}
              required
              value={newEpNum}
              onChange={(e) => setNewEpNum(Number(e.target.value))}
              className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm tabular-nums focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Title
            </label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Episode title"
              className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Lock Date & Time (Local)
            </label>
            <input
              type="datetime-local"
              required
              value={newLockLocal}
              onChange={(e) => setNewLockLocal(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 px-2.5 text-xs focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Initial Status
            </label>
            <select
              value={newStatus}
              onChange={(e) =>
                setNewStatus(e.target.value as AdminEpisode["status"])
              }
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-medium focus:border-amber-500 focus:outline-none"
            >
              <option value="draft">Draft</option>
              <option value="open">Open</option>
              <option value="locked">Locked</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={newEditsEnabled}
                onChange={(e) => setNewEditsEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-amber-600"
              />
              Allow board edits before lock
            </label>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={inheritTribes}
                onChange={(e) => setInheritTribes(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-amber-600"
              />
              Auto-carry living tribes from prior episode
            </label>
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {isPending ? "Creating..." : "Create Episode"}
          </button>
        </div>
      </form>

      {/* Existing Episodes List */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <ul className="divide-y divide-slate-100">
          {episodes.map((ep) => {
            const isEditing = editingId === ep.id;
            const formattedLock = new Intl.DateTimeFormat("en-US", {
              timeZone: seasonTimezone,
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
              timeZoneName: "short",
            }).format(new Date(ep.lockAt));

            return (
              <li key={ep.id} className="p-3.5 space-y-3">
                {!isEditing ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          Ep {ep.episodeNumber}
                          {ep.title ? `: ${ep.title}` : ""}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            ep.status === "scored"
                              ? "bg-emerald-50 text-emerald-700"
                              : ep.status === "open"
                              ? "bg-amber-50 text-amber-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {ep.status}
                        </span>
                      </div>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        Locks {formattedLock} ·{" "}
                        {ep.editsEnabled ? "Edits ON" : "Edits OFF"}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => startEdit(ep)}
                      className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Edit
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-lg bg-slate-50 p-3">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Title"
                        className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                      />
                      <input
                        type="datetime-local"
                        value={editLockLocal}
                        onChange={(e) => setEditLockLocal(e.target.value)}
                        className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs"
                      />
                      <select
                        value={editStatus}
                        onChange={(e) =>
                          setEditStatus(e.target.value as AdminEpisode["status"])
                        }
                        className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                      >
                        <option value="draft">Draft</option>
                        <option value="open">Open</option>
                        <option value="locked">Locked</option>
                        <option value="scored">Scored</option>
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={editEditsEnabled}
                          onChange={(e) => setEditEditsEnabled(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-amber-600"
                        />
                        Edits Enabled
                      </label>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleSaveEdit(ep.id)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          {isPending ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )}
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}