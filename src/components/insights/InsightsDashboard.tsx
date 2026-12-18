"use client";

import { useState } from "react";
import {
  BarChart3,
  EyeOff,
  Flame,
  Scale,
  Skull,
  TrendingUp,
} from "lucide-react";
import { CastawayValueChart } from "./CastawayValueChart";
import { ConsensusDeltaChart } from "./ConsensusDeltaChart";
import { SlotGraveyardGrid } from "./SlotGraveyardGrid";
import { StandingsHistoryChart } from "./StandingsHistoryChart";
import { TribeDominanceChart } from "./TribeDominanceChart";
import type {
  CastawayValueRow,
  ConsensusDeltaRow,
  GraveyardRow,
  StandingsHistoryRow,
  TribeDominanceRow,
} from "./types";

interface InsightsDashboardProps {
  seasonName: string;
  currentUserId: string;
  effectiveEpisodeCap: number;
  latestScoredEpisode: number;
  spoilerShieldActive: boolean;
  graveyard: GraveyardRow[];
  standingsHistory: StandingsHistoryRow[];
  consensusDelta: ConsensusDeltaRow[];
  castawayValue: CastawayValueRow[];
  tribeDominance: TribeDominanceRow[];
}

type InsightsTab =
  | "graveyard"
  | "race"
  | "consensus"
  | "castaways"
  | "tribes";

const TABS: Array<{
  key: InsightsTab;
  label: string;
  icon: typeof Skull;
}> = [
  { key: "graveyard", label: "Graveyard", icon: Skull },
  { key: "race", label: "Score Race", icon: TrendingUp },
  { key: "consensus", label: "Consensus", icon: Scale },
  { key: "castaways", label: "Castaways", icon: BarChart3 },
  { key: "tribes", label: "Tribes", icon: Flame },
];

export function InsightsDashboard({
  seasonName,
  currentUserId,
  effectiveEpisodeCap,
  latestScoredEpisode,
  spoilerShieldActive,
  graveyard,
  standingsHistory,
  consensusDelta,
  castawayValue,
  tribeDominance,
}: InsightsDashboardProps) {
  const [activeTab, setActiveTab] = useState<InsightsTab>("graveyard");

  const isShieldHidingEpisodes =
    spoilerShieldActive && effectiveEpisodeCap < latestScoredEpisode;

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Insights
          </h1>
          <p className="text-sm text-slate-500">
            {seasonName} · Server-aggregated ledger analytics
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
            isShieldHidingEpisodes
              ? "border border-indigo-200 bg-indigo-50 text-indigo-800"
              : "bg-slate-100 text-slate-700"
          }`}
        >
          {isShieldHidingEpisodes && <EyeOff className="h-3.5 w-3.5" />}
          {effectiveEpisodeCap === 0
            ? "Pre-Premiere"
            : `Through Ep ${effectiveEpisodeCap}`}
        </span>
      </div>

      {/* Horizontal Scrollable Pill Tab Bar */}
      <div
        role="tablist"
        aria-label="Insights views"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.key)}
              style={{ touchAction: "manipulation" }}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
                selected
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Analytics Panel */}
      {activeTab === "graveyard" && (
        <SlotGraveyardGrid
          rows={graveyard}
          currentUserId={currentUserId}
          effectiveEpisodeCap={effectiveEpisodeCap}
        />
      )}

      {activeTab === "race" && (
        <StandingsHistoryChart
          rows={standingsHistory}
          currentUserId={currentUserId}
        />
      )}

      {activeTab === "consensus" && (
        <ConsensusDeltaChart
          rows={consensusDelta}
          currentUserId={currentUserId}
        />
      )}

      {activeTab === "castaways" && (
        <CastawayValueChart rows={castawayValue} />
      )}

      {activeTab === "tribes" && (
        <TribeDominanceChart rows={tribeDominance} />
      )}
    </div>
  );
}