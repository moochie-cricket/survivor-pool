import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  StandingsBoard,
  type PlayerEpisodeBreakdown,
  type PlayerManualAdjustment,
  type PlayerSlotBreakdown,
  type StandingsRowItem,
} from "@/components/standings/StandingsBoard";
import { getCurrentSession } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function StandingsLeaderboard() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const supabase = await createServerSupabaseClient();

  const { data: season, error: seasonErr } = await supabase
    .from("seasons")
    .select("id, name")
    .eq("is_active", true)
    .maybeSingle();

  if (seasonErr) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Error loading season: {seasonErr.message}
      </div>
    );
  }

  if (!season) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        No active season yet.
      </div>
    );
  }

  const cap = session.effectiveEpisodeCap;

  const [standingsRes, episodesRes, weightsRes, castawaysRes, tribesRes] =
    await Promise.all([
      supabase.rpc("get_standings", {
        p_season_id: season.id,
        p_max_episode_number: cap,
      }),
      supabase
        .from("episodes")
        .select("id, episode_number, title, status")
        .eq("season_id", season.id)
        .eq("status", "scored")
        .lte("episode_number", cap)
        .order("episode_number", { ascending: true }),
      supabase
        .from("season_slot_weights")
        .select("slot_number, multiplier")
        .eq("season_id", season.id)
        .order("slot_number", { ascending: true }),
      supabase
        .from("castaways")
        .select("id, name, last_name")
        .eq("season_id", season.id),
      supabase
        .from("tribes")
        .select("id, name, color_hex")
        .eq("season_id", season.id),
    ]);

  if (standingsRes.error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Error computing standings: {standingsRes.error.message}
      </div>
    );
  }

  const standings: StandingsRowItem[] = (standingsRes.data ?? []).map((row) => ({
    userId: row.user_id,
    displayName: row.display_name,
    rank: Number(row.rank),
    prevRank: Number(row.prev_rank),
    totalPoints: Number(row.total_points),
    lastEpisodePoints: Number(row.last_episode_points),
    openSlotsCount: row.open_slots_count,
    totalSlotsCount: row.total_slots_count,
    remainingPowerPct: Number(row.remaining_power_pct),
  }));

  const visibleEpisodes = episodesRes.data ?? [];
  const visibleEpisodeIds = visibleEpisodes.map((e) => e.id);
  const slotWeights = (weightsRes.data ?? []).map((w) => ({
    slotNumber: w.slot_number,
    multiplier: Number(w.multiplier),
  }));

  const breakdownsByUserId: Record<string, PlayerEpisodeBreakdown[]> = {};

  if (visibleEpisodeIds.length > 0 && standings.length > 0) {
    const [
      epScoresRes,
      lineupsRes,
      castawayPtsRes,
      lockedRes,
      membershipsRes,
      userAdjRes,
    ] = await Promise.all([
      supabase
        .from("v_episode_user_scores")
        .select(
          "episode_id, user_id, castaway_weighted_points, manual_adjustment_points, episode_points"
        )
        .eq("season_id", season.id)
        .in("episode_id", visibleEpisodeIds),
      supabase
        .from("v_effective_lineups")
        .select("episode_id, user_id, slot_number, castaway_id, is_inherited")
        .eq("season_id", season.id)
        .in("episode_id", visibleEpisodeIds),
      supabase
        .from("v_castaway_episode_points")
        .select("episode_id, castaway_id, raw_points")
        .eq("season_id", season.id)
        .in("episode_id", visibleEpisodeIds),
      supabase
        .from("v_user_locked_slots")
        .select(
          "user_id, slot_number, locked_castaway_id, locked_in_episode_number, exit_type, returned_in_episode_number, reopen_slot_on_return"
        )
        .eq("season_id", season.id)
        .lte("locked_in_episode_number", cap),
      supabase
        .from("tribe_memberships")
        .select("episode_id, castaway_id, tribe_id")
        .in("episode_id", visibleEpisodeIds),
      supabase
        .from("score_events")
        .select("id, episode_id, target_id, points, label")
        .eq("season_id", season.id)
        .in("episode_id", visibleEpisodeIds)
        .eq("target_type", "user")
        .is("voided_at", null),
    ]);

    const castawayNameById = new Map(
      (castawaysRes.data ?? []).map((c) => [
        c.id,
        [c.name, c.last_name].filter(Boolean).join(" "),
      ])
    );

    const tribeById = new Map(
      (tribesRes.data ?? []).map((t) => [
        t.id,
        { name: t.name, color: t.color_hex },
      ])
    );

    // (episodeId:castawayId) -> tribe info
    const tribeByEpCastaway = new Map<string, { name: string; color: string }>();
    for (const m of membershipsRes.data ?? []) {
      const t = tribeById.get(m.tribe_id);
      if (t) tribeByEpCastaway.set(`${m.episode_id}:${m.castaway_id}`, t);
    }

    // (episodeId:castawayId) -> raw points
    const rawPtsByEpCastaway = new Map<string, number>();
    for (const p of castawayPtsRes.data ?? []) {
      if (p.episode_id && p.castaway_id) {
        rawPtsByEpCastaway.set(
          `${p.episode_id}:${p.castaway_id}`,
          Number(p.raw_points ?? 0)
        );
      }
    }

    // (episodeId:userId) -> episode score rollup
    const epScoreByKey = new Map<
      string,
      { castawayWeighted: number; manualAdj: number; total: number }
    >();
    for (const s of epScoresRes.data ?? []) {
      if (s.episode_id && s.user_id) {
        epScoreByKey.set(`${s.episode_id}:${s.user_id}`, {
          castawayWeighted: Number(s.castaway_weighted_points ?? 0),
          manualAdj: Number(s.manual_adjustment_points ?? 0),
          total: Number(s.episode_points ?? 0),
        });
      }
    }

    // (episodeId:userId) -> Map<slotNumber, castawayId> + inherited flag
    const lineupByKey = new Map<
      string,
      { slots: Map<number, string>; isInherited: boolean }
    >();
    for (const l of lineupsRes.data ?? []) {
      if (!l.episode_id || !l.user_id || l.slot_number === null || !l.castaway_id) {
        continue;
      }
      const key = `${l.episode_id}:${l.user_id}`;
      let entry = lineupByKey.get(key);
      if (!entry) {
        entry = { slots: new Map(), isInherited: false };
        lineupByKey.set(key, entry);
      }
      entry.slots.set(l.slot_number, l.castaway_id);
      if (l.is_inherited) entry.isInherited = true;
    }

    // (episodeId:userId) -> manual user adjustments
    const manualAdjByKey = new Map<string, PlayerManualAdjustment[]>();
    for (const ev of userAdjRes.data ?? []) {
      const key = `${ev.episode_id}:${ev.target_id}`;
      const arr = manualAdjByKey.get(key) ?? [];
      arr.push({
        id: ev.id,
        label: ev.label,
        points: Number(ev.points),
      });
      manualAdjByKey.set(key, arr);
    }

    // userId -> list of lock records
    const locksByUser = new Map<
      string,
      Array<{
        slotNumber: number;
        castawayId: string;
        lockedInEp: number;
        exitType: string | null;
        returnedInEp: number | null;
        reopenOnReturn: boolean;
      }>
    >();
    for (const lk of lockedRes.data ?? []) {
      if (
        !lk.user_id ||
        lk.slot_number === null ||
        !lk.locked_castaway_id ||
        lk.locked_in_episode_number === null
      ) {
        continue;
      }
      const arr = locksByUser.get(lk.user_id) ?? [];
      arr.push({
        slotNumber: lk.slot_number,
        castawayId: lk.locked_castaway_id,
        lockedInEp: lk.locked_in_episode_number,
        exitType: lk.exit_type,
        returnedInEp: lk.returned_in_episode_number,
        reopenOnReturn: lk.reopen_slot_on_return ?? true,
      });
      locksByUser.set(lk.user_id, arr);
    }

    // Assemble per-user episode breakdowns
    for (const player of standings) {
      const userLocks = locksByUser.get(player.userId) ?? [];

      breakdownsByUserId[player.userId] = visibleEpisodes.map((ep) => {
        const key = `${ep.id}:${player.userId}`;
        const score = epScoreByKey.get(key) ?? {
          castawayWeighted: 0,
          manualAdj: 0,
          total: 0,
        };
        const lineup = lineupByKey.get(key);
        const manualAdjustments = manualAdjByKey.get(key) ?? [];

        const slots: PlayerSlotBreakdown[] = slotWeights.map((w) => {
          const activeCastawayId = lineup?.slots.get(w.slotNumber) ?? null;

          if (activeCastawayId) {
            const rawPoints =
              rawPtsByEpCastaway.get(`${ep.id}:${activeCastawayId}`) ?? 0;
            const weightedPoints = Number(
              (rawPoints * w.multiplier).toFixed(2)
            );
            const tribe = tribeByEpCastaway.get(`${ep.id}:${activeCastawayId}`);
            const exitThisEp = userLocks.find(
              (lk) =>
                lk.slotNumber === w.slotNumber &&
                lk.castawayId === activeCastawayId &&
                lk.lockedInEp === ep.episode_number
            );

            return {
              slotNumber: w.slotNumber,
              multiplier: w.multiplier,
              status: exitThisEp ? "exited_this_ep" : "active",
              castawayName:
                castawayNameById.get(activeCastawayId) ?? "Castaway",
              tribeName: tribe?.name ?? null,
              tribeColor: tribe?.color ?? null,
              rawPoints,
              weightedPoints,
              exitEpisodeNumber: exitThisEp ? ep.episode_number : null,
              exitType: exitThisEp?.exitType ?? null,
            };
          }

          // Check if slot was already permanently locked before this episode
          const priorLock = userLocks.find(
            (lk) =>
              lk.slotNumber === w.slotNumber &&
              lk.lockedInEp < ep.episode_number &&
              (!lk.reopenOnReturn ||
                lk.returnedInEp === null ||
                lk.returnedInEp > ep.episode_number)
          );

          if (priorLock) {
            return {
              slotNumber: w.slotNumber,
              multiplier: w.multiplier,
              status: "locked",
              castawayName:
                castawayNameById.get(priorLock.castawayId) ?? "Eliminated",
              tribeName: null,
              tribeColor: null,
              rawPoints: 0,
              weightedPoints: 0,
              exitEpisodeNumber: priorLock.lockedInEp,
              exitType: priorLock.exitType,
            };
          }

          return {
            slotNumber: w.slotNumber,
            multiplier: w.multiplier,
            status: "empty",
            castawayName: null,
            tribeName: null,
            tribeColor: null,
            rawPoints: 0,
            weightedPoints: 0,
            exitEpisodeNumber: null,
            exitType: null,
          };
        });

        return {
          episodeNumber: ep.episode_number,
          episodeTitle: ep.title,
          castawayWeightedPoints: score.castawayWeighted,
          manualAdjustmentPoints: score.manualAdj,
          episodePoints: score.total,
          isInherited: lineup?.isInherited ?? false,
          slots,
          manualAdjustments,
        };
      });
    }
  }

  return (
    <StandingsBoard
      seasonName={season.name}
      currentUserId={session.userId}
      effectiveEpisodeCap={cap}
      latestScoredEpisode={session.latestScoredEpisode}
      spoilerShieldActive={session.spoilerShieldEnabled}
      standings={standings}
      breakdownsByUserId={breakdownsByUserId}
    />
  );
}

function StandingsSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-28 rounded bg-slate-200" />
          <div className="h-4 w-48 rounded bg-slate-200" />
        </div>
        <div className="h-6 w-24 rounded-full bg-slate-200" />
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-[68px] px-4 py-3.5" />
        ))}
      </div>
    </div>
  );
}

export default function StandingsPage() {
  return (
    <Suspense fallback={<StandingsSkeleton />}>
      <StandingsLeaderboard />
    </Suspense>
  );
}