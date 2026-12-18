"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { getContrastTextColor } from "@/lib/utils/colors";
import type { TribeDominanceRow } from "./types";

interface TribeDominanceChartProps {
  rows: TribeDominanceRow[];
}

interface TooltipItem {
  name?: string | number;
  value?: number | string;
  color?: string;
}

function TribeTooltip({
  active,
  label,
  payload,
  mode,
}: {
  active?: boolean;
  label?: string | number;
  payload?: TooltipItem[];
  mode: "total" | "perMember";
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="max-w-[220px] rounded-xl border border-slate-200 bg-white/95 p-2.5 text-xs shadow-lg backdrop-blur">
      <p className="mb-1.5 font-bold text-slate-900">{label}</p>
      <ul className="space-y-1">
        {payload.map((entry, idx) => (
          <li
            key={`${entry.name}-${idx}`}
            className="flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-1.5 text-slate-700">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: entry.color }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-bold tabular-nums text-slate-900">
              {Number(entry.value ?? 0).toFixed(1)}
              {mode === "perMember" ? " / mbr" : " pts"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TribeDominanceChart({ rows }: TribeDominanceChartProps) {
  const [mode, setMode] = useState<"total" | "perMember">("total");

  const { tribes, chartData, tribeTotals } = useMemo(() => {
    const tribeMap = new Map<string, { id: string; name: string; color: string }>();
    const epMap = new Map<number, Record<string, string | number>>();
    const totalsMap = new Map<
      string,
      {
        id: string;
        name: string;
        color: string;
        totalPoints: number;
        challengePoints: number;
        survivalPoints: number;
        twistPoints: number;
        latestMembers: number;
      }
    >();

    for (const r of rows) {
      tribeMap.set(r.tribeId, {
        id: r.tribeId,
        name: r.tribeName,
        color: r.tribeColor,
      });

      let epObj = epMap.get(r.episodeNumber);
      if (!epObj) {
        epObj = { episodeLabel: `Ep ${r.episodeNumber}` };
        epMap.set(r.episodeNumber, epObj);
      }
      epObj[r.tribeId] = mode === "total" ? r.totalPoints : r.pointsPerMember;

      const agg = totalsMap.get(r.tribeId) ?? {
        id: r.tribeId,
        name: r.tribeName,
        color: r.tribeColor,
        totalPoints: 0,
        challengePoints: 0,
        survivalPoints: 0,
        twistPoints: 0,
        latestMembers: r.memberCount,
      };
      agg.totalPoints += r.totalPoints;
      agg.challengePoints += r.challengePoints;
      agg.survivalPoints += r.survivalPoints;
      agg.twistPoints += r.twistPoints;
      agg.latestMembers = r.memberCount;
      totalsMap.set(r.tribeId, agg);
    }

    return {
      tribes: Array.from(tribeMap.values()),
      chartData: Array.from(epMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([, obj]) => obj),
      tribeTotals: Array.from(totalsMap.values()).sort(
        (a, b) => b.totalPoints - a.totalPoints
      ),
    };
  }, [rows, mode]);

  if (chartData.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        No tribe scoring data visible yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Tribe Dominance
            </h2>
            <p className="text-xs text-slate-500">
              {mode === "total"
                ? "Total raw points earned by each tribe per episode."
                : "Average raw points per tribe member (adjusts for boots)."}
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setMode("total")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                mode === "total"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Total Pts
            </button>
            <button
              type="button"
              onClick={() => setMode("perMember")}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                mode === "perMember"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Pts / Member
            </button>
          </div>
        </div>

        <div className="h-[280px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 12, left: -12, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis
                dataKey="episodeLabel"
                tick={{ fontSize: 12, fill: "#475569" }}
                axisLine={{ stroke: "#CBD5E1" }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12, fill: "#475569" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={<TribeTooltip mode={mode} />}
                wrapperStyle={{ zIndex: 30 }}
              />
              {tribes.map((t) => (
                <Bar
                  key={t.id}
                  dataKey={t.id}
                  name={t.name}
                  stackId={mode === "total" ? "tribeStack" : undefined}
                  fill={t.color}
                  radius={mode === "perMember" ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                  maxBarSize={48}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Cumulative Tribe Summary Cards */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {tribeTotals.map((t) => {
          const textColor = getContrastTextColor(t.color);
          return (
            <div
              key={t.id}
              className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-xs space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold"
                  style={{ backgroundColor: t.color, color: textColor }}
                >
                  {t.name}
                </span>
                <span className="text-lg font-bold tabular-nums text-slate-900">
                  {t.totalPoints.toFixed(1)} pts
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                <span>Challenge: {t.challengePoints.toFixed(0)}</span>
                <span>Survival: {t.survivalPoints.toFixed(0)}</span>
                <span>Twist: {t.twistPoints.toFixed(0)}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}