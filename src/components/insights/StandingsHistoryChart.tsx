"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { StandingsHistoryRow } from "./types";

interface StandingsHistoryChartProps {
  rows: StandingsHistoryRow[];
  currentUserId: string;
}

const PALETTE = [
  "#D97706", // amber (primary/user)
  "#2563EB", // blue
  "#E11D48", // rose
  "#059669", // emerald
  "#7C3AED", // violet
  "#0891B2", // cyan
  "#EA580C", // orange
  "#4F46E5", // indigo
  "#0D9488", // teal
  "#DB2777", // pink
];

interface TooltipItem {
  name?: string | number;
  value?: number | string;
  color?: string;
}

function RaceTooltip({
  active,
  label,
  payload,
  mode,
}: {
  active?: boolean;
  label?: string | number;
  payload?: TooltipItem[];
  mode: "rank" | "points";
}) {
  if (!active || !payload || payload.length === 0) return null;

  const sorted = [...payload].sort((a, b) => {
    const av = Number(a.value ?? 0);
    const bv = Number(b.value ?? 0);
    return mode === "rank" ? av - bv : bv - av;
  });

  return (
    <div className="max-w-[220px] rounded-xl border border-slate-200 bg-white/95 p-2.5 text-xs shadow-lg backdrop-blur">
      <p className="mb-1.5 font-bold text-slate-900">{label}</p>
      <ul className="space-y-1">
        {sorted.map((entry, idx) => (
          <li
            key={`${entry.name}-${idx}`}
            className="flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-1.5 truncate text-slate-700">
              <span
                className="h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              <span className="truncate">{entry.name}</span>
            </span>
            <span className="font-bold tabular-nums text-slate-900 shrink-0">
              {mode === "rank"
                ? `#${entry.value}`
                : `${Number(entry.value).toFixed(1)} pts`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StandingsHistoryChart({
  rows,
  currentUserId,
}: StandingsHistoryChartProps) {
  const [mode, setMode] = useState<"rank" | "points">("points");

  const { players, chartData } = useMemo(() => {
    const playerMap = new Map<string, { id: string; name: string }>();
    const epMap = new Map<
      number,
      Record<string, string | number>
    >();

    for (const r of rows) {
      if (!playerMap.has(r.userId)) {
        playerMap.set(r.userId, { id: r.userId, name: r.displayName });
      }
      let epObj = epMap.get(r.episodeNumber);
      if (!epObj) {
        epObj = { episodeLabel: `Ep ${r.episodeNumber}` };
        epMap.set(r.episodeNumber, epObj);
      }
      epObj[r.userId] = mode === "rank" ? r.rank : r.cumulativePoints;
    }

    // Put current user first so they get the amber highlight color
    const playerList = Array.from(playerMap.values()).sort((a, b) => {
      if (a.id === currentUserId) return -1;
      if (b.id === currentUserId) return 1;
      return a.name.localeCompare(b.name);
    });

    const sortedData = Array.from(epMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([, obj]) => obj);

    return { players: playerList, chartData: sortedData };
  }, [rows, mode, currentUserId]);

  if (chartData.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        No scored episodes visible yet. Score Episode 1 or reveal episodes in
        Spoiler Shield to view the race chart.
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {mode === "points" ? "Cumulative Score Race" : "Rank Bump Chart"}
          </h2>
          <p className="text-xs text-slate-500">
            {mode === "points"
              ? "Running weighted points across scored episodes."
              : "Weekly leaderboard position (#1 at top)."}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          <button
            type="button"
            onClick={() => setMode("points")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === "points"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Score Race
          </button>
          <button
            type="button"
            onClick={() => setMode("rank")}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === "rank"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Rank Bump
          </button>
        </div>
      </div>

      {/* Custom Legend */}
      <div className="flex flex-wrap gap-2">
        {players.map((p, idx) => {
          const color = PALETTE[idx % PALETTE.length];
          const isMe = p.id === currentUserId;
          return (
            <span
              key={p.id}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                isMe
                  ? "border-amber-300 bg-amber-50 text-amber-900 font-semibold"
                  : "border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: color }}
              />
              {p.name}
              {isMe ? " (You)" : ""}
            </span>
          );
        })}
      </div>

      <div className="h-[300px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis
              dataKey="episodeLabel"
              tick={{ fontSize: 12, fill: "#475569" }}
              axisLine={{ stroke: "#CBD5E1" }}
              tickLine={false}
            />
            <YAxis
              reversed={mode === "rank"}
              allowDecimals={false}
              domain={mode === "rank" ? [1, Math.max(players.length, 2)] : ["auto", "auto"]}
              tick={{ fontSize: 12, fill: "#475569" }}
              tickFormatter={(v) => (mode === "rank" ? `#${v}` : `${v}`)}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              content={<RaceTooltip mode={mode} />}
              wrapperStyle={{ zIndex: 30 }}
            />
            {players.map((p, idx) => {
              const color = PALETTE[idx % PALETTE.length];
              const isMe = p.id === currentUserId;
              return (
                <Line
                  key={p.id}
                  type="monotone"
                  dataKey={p.id}
                  name={p.name}
                  stroke={color}
                  strokeWidth={isMe ? 3.2 : 2}
                  dot={{ r: isMe ? 5 : 4, strokeWidth: 2, fill: "#ffffff" }}
                  activeDot={{ r: 6 }}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}