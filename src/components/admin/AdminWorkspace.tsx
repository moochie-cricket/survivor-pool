"use client";

import { useState } from "react";
import { Calendar, Flame, Shield, UserCog } from "lucide-react";
import {
  AdminConsole,
  type AdminCastaway,
  type AdminEpisode,
  type AdminPlayer,
  type AdminRubricItem,
  type AdminTribe,
  type LedgerEntry,
} from "./AdminConsole";
import { EpisodeManagerPanel } from "./EpisodeManagerPanel";
import { GodModeRosterPanel, type GodModePlayer } from "./GodModeRosterPanel";
import {
  TribeManagerPanel,
  type TribeLifecycleCastaway,
  type TribeLifecycleItem,
} from "./TribeManagerPanel";

interface AdminWorkspaceProps {
  seasonId: string;
  seasonName: string;
  seasonTimezone: string;
  currentAdminId: string;
  episodes: AdminEpisode[];
  selectedEpisode: AdminEpisode;
  tribes: AdminTribe[];
  lifecycleTribes: TribeLifecycleItem[];
  castaways: AdminCastaway[];
  lifecycleCastaways: TribeLifecycleCastaway[];
  rubric: AdminRubricItem[];
  players: AdminPlayer[];
  godModePlayers: GodModePlayer[];
  ledger: LedgerEntry[];
}

type AdminSection = "scoring" | "tribes" | "episodes" | "godmode";

const SECTIONS: Array<{
  key: AdminSection;
  label: string;
  icon: typeof Flame;
}> = [
  { key: "scoring", label: "Score Episode", icon: Flame },
  { key: "tribes", label: "Tribes", icon: Shield },
  { key: "episodes", label: "Episodes", icon: Calendar },
  { key: "godmode", label: "God Mode", icon: UserCog },
];

export function AdminWorkspace(props: AdminWorkspaceProps) {
  const [section, setSection] = useState<AdminSection>("scoring");

  return (
    <div className="space-y-4">
      {/* Segmented Section Tabs (Section 6.5) */}
      <div
        role="tablist"
        aria-label="Admin sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {SECTIONS.map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(tab.key)}
              style={{ touchAction: "manipulation" }}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors shrink-0 ${
                active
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

      {section === "scoring" && (
        <AdminConsole
          seasonId={props.seasonId}
          seasonName={props.seasonName}
          episodes={props.episodes}
          selectedEpisode={props.selectedEpisode}
          tribes={props.tribes}
          castaways={props.castaways}
          rubric={props.rubric}
          players={props.players}
          ledger={props.ledger}
        />
      )}

      {section === "tribes" && (
        <TribeManagerPanel
          seasonId={props.seasonId}
          episodeId={props.selectedEpisode.id}
          episodeNumber={props.selectedEpisode.episodeNumber}
          tribes={props.lifecycleTribes}
          castaways={props.lifecycleCastaways}
        />
      )}

      {section === "episodes" && (
        <EpisodeManagerPanel
          seasonId={props.seasonId}
          seasonTimezone={props.seasonTimezone}
          episodes={props.episodes}
        />
      )}

      {section === "godmode" && (
        <GodModeRosterPanel
          seasonId={props.seasonId}
          episodeNumber={props.selectedEpisode.episodeNumber}
          currentAdminId={props.currentAdminId}
          players={props.godModePlayers}
        />
      )}
    </div>
  );
}