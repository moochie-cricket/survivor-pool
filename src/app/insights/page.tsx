import { redirect } from "next/navigation";
import { Suspense } from "react";
import { InsightsDashboard } from "@/components/insights/InsightsDashboard";
import type {
  CastawayValueRow,
  ConsensusDeltaRow,
  GraveyardRow,
  StandingsHistoryRow,
  TribeDominanceRow,
} from "@/components/insights/types";
import { getCurrentSession } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function InsightsDataLoader() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const supabase = await createServerSupabaseClient();

  const { data: season } = await supabase
    .from("seasons")
    .select("id, name")
    .eq("is_active", true)
    .maybeSingle();

  if (!season) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        No active season found.
      </div>
    );
  }

  const cap = session.effectiveEpisodeCap;

  const [graveyardRes, historyRes, consensusRes, valueRes, tribeRes] =
    await Promise.all([
      supabase.rpc("rpc_slot_graveyard", {
        p_season_id: season.id,
        p_max_episode_number: cap,
      }),
      supabase.rpc("rpc_standings_history", {
        p_season_id: season.id,
        p_max_episode_number: cap,
      }),
      supabase.rpc("rpc_consensus_delta", {
        p_season_id: season.id,
        p_episode_number: cap > 0 ? cap : undefined,
        p_max_episode_number: cap,
      }),
      supabase.rpc("rpc_castaway_value", {
        p_season_id: season.id,
        p_max_episode_number: cap,
      }),
      supabase.rpc("rpc_tribe_dominance", {
        p_season_id: season.id,
        p_max_episode_number: cap,
      }),
    ]);

  const firstError =
    graveyardRes.error ??
    historyRes.error ??
    consensusRes.error ??
    valueRes.error ??
    tribeRes.error;

  if (firstError) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Error loading insights: {firstError.message}
      </div>
    );
  }

  const graveyard: GraveyardRow[] = (graveyardRes.data ?? []).map((r) => ({
    userId: r.user_id,
    displayName: r.display_name,
    slotNumber: r.slot_number,
    multiplier: Number(r.multiplier),
    isLocked: r.is_locked,
    lockedCastawayId: r.locked_castaway_id,
    lockedCastawayName: r.locked_castaway_name,
    lockedCastawayHeadshotUrl: r.locked_castaway_headshot_url,
    lockedInEpisodeNumber: r.locked_in_episode_number,
    exitType: r.exit_type,
    remainingPowerPct: Number(r.remaining_power_pct),
    openSlotsCount: r.open_slots_count,
    totalSlotsCount: r.total_slots_count,
  }));

  const standingsHistory: StandingsHistoryRow[] = (historyRes.data ?? []).map(
    (r) => ({
      episodeNumber: r.episode_number,
      episodeTitle: r.episode_title,
      userId: r.user_id,
      displayName: r.display_name,
      episodePoints: Number(r.episode_points),
      cumulativePoints: Number(r.cumulative_points),
      rank: Number(r.rank),
    })
  );

  const consensusDelta: ConsensusDeltaRow[] = (consensusRes.data ?? []).map(
    (r) => ({
      episodeNumber: r.episode_number,
      castawayId: r.castaway_id,
      castawayName: r.castaway_name,
      tribeName: r.tribe_name,
      tribeColor: r.tribe_color,
      userId: r.user_id,
      displayName: r.display_name,
      userSlot: r.user_slot,
      consensusAvgSlot: Number(r.consensus_avg_slot),
      boldnessDelta: Number(r.boldness_delta),
      playerCount: r.player_count,
    })
  );

  const castawayValue: CastawayValueRow[] = (valueRes.data ?? []).map((r) => ({
    castawayId: r.castaway_id,
    castawayName: r.castaway_name,
    tribeName: r.tribe_name,
    tribeColor: r.tribe_color,
    isEliminated: r.is_eliminated,
    exitEpisodeNumber: r.exit_episode_number,
    challengePoints: Number(r.challenge_points),
    survivalPoints: Number(r.survival_points),
    twistPoints: Number(r.twist_points),
    manualPoints: Number(r.manual_points),
    totalPoints: Number(r.total_points),
    episodesPlayed: r.episodes_played,
    avgPointsPerEpisode: Number(r.avg_points_per_episode),
  }));

  const tribeDominance: TribeDominanceRow[] = (tribeRes.data ?? []).map(
    (r) => ({
      episodeNumber: r.episode_number,
      tribeId: r.tribe_id,
      tribeName: r.tribe_name,
      tribeColor: r.tribe_color,
      isMergedTribe: r.is_merged_tribe,
      memberCount: r.member_count,
      totalPoints: Number(r.total_points),
      challengePoints: Number(r.challenge_points),
      survivalPoints: Number(r.survival_points),
      twistPoints: Number(r.twist_points),
      pointsPerMember: Number(r.points_per_member),
    })
  );

  return (
    <InsightsDashboard
      seasonName={season.name}
      currentUserId={session.userId}
      effectiveEpisodeCap={cap}
      latestScoredEpisode={session.latestScoredEpisode}
      spoilerShieldActive={session.spoilerShieldEnabled}
      graveyard={graveyard}
      standingsHistory={standingsHistory}
      consensusDelta={consensusDelta}
      castawayValue={castawayValue}
      tribeDominance={tribeDominance}
    />
  );
}

function InsightsSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-28 rounded bg-slate-200" />
          <div className="h-4 w-56 rounded bg-slate-200" />
        </div>
        <div className="h-6 w-24 rounded-full bg-slate-200" />
      </div>
      <div className="flex gap-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-10 w-24 rounded-full bg-slate-200" />
        ))}
      </div>
      <div className="h-72 rounded-xl border border-slate-200 bg-white" />
    </div>
  );
}

export default function InsightsPage() {
  return (
    <Suspense fallback={<InsightsSkeleton />}>
      <InsightsDataLoader />
    </Suspense>
  );
}