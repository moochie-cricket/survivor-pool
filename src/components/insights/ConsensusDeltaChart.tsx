"use client";

import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Flame } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { ConsensusDeltaRow } from "./types";

interface ConsensusDeltaChartProps {
  rows: ConsensusDeltaRow[];
  currentUserId: string;
}

interface TooltipItem {
  payload?: ConsensusDeltaRow;
}

function ConsensusTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipItem[];
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;

  const delta = item.boldnessDelta;
  return (
    <div className="max-w-[220px] rounded-xl border border-slate-200 bg-white/95 p-2.5 text-xs shadow-lg backdrop-blur">
      <p className="font-bold text-slate-900">{item.castawayName}</p>
      {item.tribeName && (
        <p className="text-[11px] text-slate-500">{item.tribeName}</p>
      )}
      <div className="mt-1.5 space-y-0.5 tabular-nums">
        <p className="text-slate-700">
          {item.displayName}&apos;s Slot:{" "}
          <span className="font-bold text-slate-900">#{item.userSlot}</span>
        </p>
        <p className="text-slate-700">
          Family Avg:{" "}
          <span className="font-bold text-slate-900">
            #{item.consensusAvgSlot.toFixed(1)}
          </span>
        </p>
        <p
          className={`font-bold ${
            delta > 0
              ? "text-emerald-700"
              : delta < 0
              ? "text-rose-700"
              : "text-slate-600"
          }`}
        >
          Boldness Delta: {delta > 0 ? "+" : ""}
          {delta.toFixed(1)}
        </p>
      </div>
    </div>
  );
}

export function ConsensusDeltaChart({
  rows,
  currentUserId,
}: ConsensusDeltaChartProps) {
  const players = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(r.userId, r.displayName);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  const [selectedUserId, setSelectedUserId] = useState<string>(
    players.some((p) => p.id === currentUserId)
      ? currentUserId
      : players[0]?.id ?? ""
  );

  const activeUserId = players.some((p) => p.id === selectedUserId)
    ? selectedUserId
    : players[0]?.id ?? "";

  const { userRows, biggestContrarian, boldestReach, biggestFade, episodeNum } =
    useMemo(() => {
      if (rows.length === 0) {
        return {
          userRows: [] as ConsensusDeltaRow[],
          biggestContrarian: null as ConsensusDeltaRow | null,
          boldestReach: null as ConsensusDeltaRow | null,
          biggestFade: null as ConsensusDeltaRow | null,
          episodeNum: 0,
        };
      }

      // Pool-wide largest absolute single-player deviation from consensus
      const contrarian = [...rows].sort(
        (a, b) => Math.abs(b.boldnessDelta) - Math.abs(a.boldnessDelta)
      )[0];

      const filtered = rows
        .filter((r) => r.userId === activeUserId)
        .sort((a, b) => b.boldnessDelta - a.boldnessDelta);

      const reach =
        filtered.find((r) => r.boldnessDelta > 0) ?? filtered[0] ?? null;
      const fade =
        [...filtered].reverse().find((r) => r.boldnessDelta < 0) ??
        filtered[filtered.length - 1] ??
        null;

      return {
        userRows: filtered,
        biggestContrarian: contrarian ?? null,
        boldestReach: reach,
        biggestFade: fade,
        episodeNum: rows[0].episodeNumber,
      };
    }, [rows, activeUserId]);

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        Consensus comparisons unlock once Episode 1 is scored and visible.
      </div>
    );
  }

  const chartHeight = Math.max(280, userRows.length * 30 + 36);

  return (
    <div className="space-y-4">
      {/* Auto-Highlighted Callout Cards (Swipeable on mobile, 3-col on md+) */}
      <div className="flex gap-2.5 overflow-x-auto pb-1 md:grid md:grid-cols-3 md:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {biggestContrarian && (
          <div className="min-w-[240px] flex-1 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
            <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-amber-800">
              <Flame className="h-3.5 w-3.5" />
              Pool-Wide Boldest Call
            </p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {biggestContrarian.displayName} → {biggestContrarian.castawayName}
            </p>
            <p className="mt-0.5 text-xs text-slate-700 tabular-nums">
              Ranked #{biggestContrarian.userSlot} vs. family avg #
              {biggestContrarian.consensusAvgSlot.toFixed(1)} (
              {biggestContrarian.boldnessDelta > 0 ? "+" : ""}
              {biggestContrarian.boldnessDelta.toFixed(1)})
            </p>
          </div>
        )}

        {boldestReach && (
          <div className="min-w-[240px] flex-1 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
            <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
              <ArrowUpRight className="h-3.5 w-3.5" />
              Highest Conviction
            </p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {boldestReach.castawayName} (#{boldestReach.userSlot})
            </p>
            <p className="mt-0.5 text-xs text-slate-700 tabular-nums">
              Family avg #{boldestReach.consensusAvgSlot.toFixed(1)} ·{" "}
              <span className="font-semibold text-emerald-700">
                +{boldestReach.boldnessDelta.toFixed(1)} higher
              </span>
            </p>
          </div>
        )}

        {biggestFade && (
          <div className="min-w-[240px] flex-1 rounded-xl border border-rose-200 bg-rose-50/70 p-3.5">
            <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-rose-800">
              <ArrowDownRight className="h-3.5 w-3.5" />
              Biggest Fade
            </p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {biggestFade.castawayName} (#{biggestFade.userSlot})
            </p>
            <p className="mt-0.5 text-xs text-slate-700 tabular-nums">
              Family avg #{biggestFade.consensusAvgSlot.toFixed(1)} ·{" "}
              <span className="font-semibold text-rose-700">
                {biggestFade.boldnessDelta.toFixed(1)} lower
              </span>
            </p>
          </div>
        )}
      </div>

      {/* Diverging Boldness Delta Chart */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Family Consensus vs. Pick (Ep {episodeNum})
            </h2>
            <p className="text-xs text-slate-500">
              Green = ranked higher than family average · Red = faded below
              family average.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="consensus-player-select"
              className="text-xs font-medium text-slate-600"
            >
              Player:
            </label>
            <select
              id="consensus-player-select"
              value={activeUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-amber-500 focus:outline-none"
            >
              {players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.id === currentUserId ? " (You)" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="w-full min-w-0" style={{ height: chartHeight }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={userRows}
              layout="vertical"
              margin={{ top: 8, right: 20, left: 4, bottom: 8 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                horizontal={false}
                stroke="#E2E8F0"
              />
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: "#475569" }}
                tickFormatter={(v) => (Number(v) > 0 ? `+${v}` : `${v}`)}
                axisLine={{ stroke: "#CBD5E1" }}
              />
              <YAxis
                type="category"
                dataKey="castawayName"
                width={74}
                tick={{ fontSize: 11, fill: "#0F172A", fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <ReferenceLine x={0} stroke="#64748B" strokeWidth={1.5} />
              <Tooltip
                content={<ConsensusTooltip />}
                wrapperStyle={{ zIndex: 30 }}
              />
              <Bar dataKey="boldnessDelta" radius={[4, 4, 4, 4]} barSize={16}>
                {userRows.map((entry) => (
                  <Cell
                    key={entry.castawayId}
                    fill={
                      entry.boldnessDelta > 0
                        ? "#10B981"
                        : entry.boldnessDelta < 0
                        ? "#F43F5E"
                        : "#94A3B8"
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}