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
import type { CastawayValueRow } from "./types";

interface CastawayValueChartProps {
  rows: CastawayValueRow[];
}

interface TooltipItem {
  payload?: CastawayValueRow;
}

function ValueTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipItem[];
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;

  return (
    <div className="max-w-[220px] rounded-xl border border-slate-200 bg-white/95 p-2.5 text-xs shadow-lg backdrop-blur">
      <p className="font-bold text-slate-900">
        {item.castawayName}
        {item.isEliminated ? ` (Out Ep ${item.exitEpisodeNumber})` : ""}
      </p>
      {item.tribeName && (
        <p className="text-[11px] text-slate-500">{item.tribeName}</p>
      )}
      <div className="mt-1.5 space-y-0.5 tabular-nums">
        <p className="flex justify-between gap-4 text-amber-800">
          <span>Challenge:</span>
          <span className="font-bold">{item.challengePoints.toFixed(1)}</span>
        </p>
        <p className="flex justify-between gap-4 text-emerald-800">
          <span>Survival:</span>
          <span className="font-bold">{item.survivalPoints.toFixed(1)}</span>
        </p>
        <p className="flex justify-between gap-4 text-purple-800">
          <span>Twist:</span>
          <span className="font-bold">{item.twistPoints.toFixed(1)}</span>
        </p>
        {item.manualPoints !== 0 && (
          <p className="flex justify-between gap-4 text-slate-700">
            <span>Manual:</span>
            <span className="font-bold">{item.manualPoints.toFixed(1)}</span>
          </p>
        )}
        <div className="mt-1 border-t border-slate-100 pt-1 flex justify-between gap-4 font-bold text-slate-900">
          <span>Total ({item.avgPointsPerEpisode.toFixed(1)}/ep):</span>
          <span>{item.totalPoints.toFixed(1)}</span>
        </div>
      </div>
    </div>
  );
}

export function CastawayValueChart({ rows }: CastawayValueChartProps) {
  const [activeOnly, setActiveOnly] = useState(false);
  const [metric, setMetric] = useState<"total" | "avg">("total");

  const chartData = useMemo(() => {
    const filtered = activeOnly ? rows.filter((r) => !r.isEliminated) : rows;
    return [...filtered].sort((a, b) =>
      metric === "total"
        ? b.totalPoints - a.totalPoints
        : b.avgPointsPerEpisode - a.avgPointsPerEpisode
    );
  }, [rows, activeOnly, metric]);

  const hasAnyPoints = rows.some((r) => r.totalPoints !== 0);

  if (rows.length === 0 || !hasAnyPoints) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        No castaway score events visible yet.
      </div>
    );
  }

  const chartHeight = Math.max(320, chartData.length * 30 + 36);

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Castaway Value Breakdown
          </h2>
          <p className="text-xs text-slate-500">
            Raw points split by scoring category (before slot multipliers).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveOnly((prev) => !prev)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              activeOnly
                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {activeOnly ? "Active Only" : "All Castaways"}
          </button>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setMetric("total")}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                metric === "total"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Total
            </button>
            <button
              type="button"
              onClick={() => setMetric("avg")}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                metric === "avg"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              Pts / Ep
            </button>
          </div>
        </div>
      </div>

      {/* Category Legend */}
      {metric === "total" && (
        <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-500" />
            Challenge
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
            Survival
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-purple-500" />
            Twist
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-500" />
            Manual
          </span>
        </div>
      )}

      <div className="w-full min-w-0" style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 6, right: 18, left: 4, bottom: 6 }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              horizontal={false}
              stroke="#E2E8F0"
            />
            <XAxis
              type="number"
              tick={{ fontSize: 11, fill: "#475569" }}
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
            <Tooltip
              content={<ValueTooltip />}
              wrapperStyle={{ zIndex: 30 }}
            />
            {metric === "total" ? (
              <>
                <Bar
                  dataKey="challengePoints"
                  name="Challenge"
                  stackId="a"
                  fill="#F59E0B"
                  barSize={16}
                />
                <Bar
                  dataKey="survivalPoints"
                  name="Survival"
                  stackId="a"
                  fill="#10B981"
                  barSize={16}
                />
                <Bar
                  dataKey="twistPoints"
                  name="Twist"
                  stackId="a"
                  fill="#A855F7"
                  barSize={16}
                />
                <Bar
                  dataKey="manualPoints"
                  name="Manual"
                  stackId="a"
                  fill="#64748B"
                  radius={[0, 4, 4, 0]}
                  barSize={16}
                />
              </>
            ) : (
              <Bar
                dataKey="avgPointsPerEpisode"
                name="Avg Pts / Ep"
                fill="#0F172A"
                radius={[0, 4, 4, 0]}
                barSize={16}
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}