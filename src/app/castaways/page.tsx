import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  CastawaysDirectory,
  type CastawayDirectoryItem,
  type CastawayScoreLogItem,
  type CastawayTribeOption,
  type CastawayTribeSpan,
} from "@/components/castaways/CastawaysDirectory";
import { getCurrentSession } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function CastawaysDataLoader() {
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
  // Always allow Episode 1 starting tribes to show even if cap === 0 (pre-premiere),
  // but never leak tribe swaps or merges from episodes > cap.
  const tribeHorizonEp = Math.max(1, cap);

  const { data: episodes } = await supabase
    .from("episodes")
    .select("id, episode_number, status")
    .eq("season_id", season.id)
    .order("episode_number", { ascending: true });

  const allEpisodes = episodes ?? [];
  const epNumById = new Map(allEpisodes.map((e) => [e.id, e.episode_number]));

  const visibleScoredEpisodeIds = allEpisodes
    .filter((e) => e.status === "scored" && e.episode_number <= cap)
    .map((e) => e.id);

  const visibleTribeEpisodes = allEpisodes.filter(
    (e) => e.episode_number <= tribeHorizonEp
  );
  const visibleTribeEpisodeIds = visibleTribeEpisodes.map((e) => e.id);

  // Use the latest visible episode for the user's own board slot badges (spoiler-safe)
  const badgeEpisode =
    visibleTribeEpisodes[visibleTribeEpisodes.length - 1] ?? allEpisodes[0] ?? null;

  const [
    castawaysRes,
    tribesRes,
    exitsRes,
    membershipsRes,
    eventsRes,
    myLineupRes,
  ] = await Promise.all([
    supabase
      .from("castaways")
      .select("id, name, last_name, headshot_url")
      .eq("season_id", season.id)
      .order("name", { ascending: true }),
    supabase
      .from("tribes")
      .select("id, name, color_hex, status, created_episode_number")
      .eq("season_id", season.id)
      .lte("created_episode_number", tribeHorizonEp)
      .order("created_episode_number", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("castaway_exits")
      .select("id, episode_id, castaway_id, exit_type, returned_in_episode_id")
      .eq("season_id", season.id)
      .is("voided_at", null),
    visibleTribeEpisodeIds.length > 0
      ? supabase
          .from("tribe_memberships")
          .select("episode_id, tribe_id, castaway_id")
          .in("episode_id", visibleTribeEpisodeIds)
      : Promise.resolve({ data: [] }),
    visibleScoredEpisodeIds.length > 0
      ? supabase
          .from("score_events")
          .select(
            "id, episode_id, category, target_type, target_id, points, label, excluded_castaway_ids, created_at"
          )
          .eq("season_id", season.id)
          .in("episode_id", visibleScoredEpisodeIds)
          .in("target_type", ["castaway", "tribe"])
          .is("voided_at", null)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    badgeEpisode
      ? supabase
          .from("v_effective_lineups")
          .select("slot_number, castaway_id")
          .eq("episode_id", badgeEpisode.id)
          .eq("user_id", session.userId)
      : Promise.resolve({ data: [] }),
  ]);

  const tribes: CastawayTribeOption[] = (tribesRes.data ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    colorHex: t.color_hex,
    status: t.status,
  }));
  const tribeById = new Map(tribes.map((t) => [t.id, t]));

  // Map (episode_id + ":" + tribe_id) -> castaway_ids for exact tribe event fan-out
  const tribeRosterByEp = new Map<string, string[]>();
  // Map castaway_id -> sorted list of { episodeNumber, tribeId }
  const membershipsByCastaway = new Map<
    string,
    Array<{ episodeNumber: number; tribeId: string }>
  >();

  for (const m of membershipsRes.data ?? []) {
    const epNum = epNumById.get(m.episode_id);
    if (epNum === undefined) continue;

    const rosterKey = `${m.episode_id}:${m.tribe_id}`;
    const roster = tribeRosterByEp.get(rosterKey) ?? [];
    roster.push(m.castaway_id);
    tribeRosterByEp.set(rosterKey, roster);

    const hist = membershipsByCastaway.get(m.castaway_id) ?? [];
    hist.push({ episodeNumber: epNum, tribeId: m.tribe_id });
    membershipsByCastaway.set(m.castaway_id, hist);
  }

  // Strictly enforce Spoiler Shield cap on eliminations (and any returnees)
  const exitByCastaway = new Map<
    string,
    { episodeNumber: number; exitType: string }
  >();
  for (const ex of exitsRes.data ?? []) {
    const exitEp = epNumById.get(ex.episode_id);
    if (exitEp === undefined || exitEp > cap) continue;

    const returnEp = ex.returned_in_episode_id
      ? epNumById.get(ex.returned_in_episode_id) ?? null
      : null;

    // If the castaway returned at or before cap, they are active again
    if (returnEp !== null && returnEp <= cap) continue;

    const existing = exitByCastaway.get(ex.castaway_id);
    if (!existing || exitEp >= existing.episodeNumber) {
      exitByCastaway.set(ex.castaway_id, {
        episodeNumber: exitEp,
        exitType: ex.exit_type,
      });
    }
  }

  // Fan out scored events into per-castaway logs and category totals
  const logsByCastaway = new Map<string, CastawayScoreLogItem[]>();
  const addLog = (castawayId: string, item: CastawayScoreLogItem) => {
    const arr = logsByCastaway.get(castawayId) ?? [];
    arr.push(item);
    logsByCastaway.set(castawayId, arr);
  };

  for (const ev of eventsRes.data ?? []) {
    const epNum = epNumById.get(ev.episode_id);
    if (epNum === undefined || epNum > cap) continue;

    const category = (ev.category ?? "manual") as CastawayScoreLogItem["category"];
    const pts = Number(ev.points);

    if (ev.target_type === "castaway") {
      addLog(ev.target_id, {
        key: `${ev.id}-${ev.target_id}`,
        episodeNumber: epNum,
        label: ev.label,
        category,
        points: pts,
        source: "individual",
        tribeName: null,
      });
    } else if (ev.target_type === "tribe") {
      const members = tribeRosterByEp.get(`${ev.episode_id}:${ev.target_id}`) ?? [];
      const excluded = new Set(ev.excluded_castaway_ids ?? []);
      const tribeName = tribeById.get(ev.target_id)?.name ?? null;

      for (const castawayId of members) {
        if (excluded.has(castawayId)) continue;
        addLog(castawayId, {
          key: `${ev.id}-${castawayId}`,
          episodeNumber: epNum,
          label: ev.label,
          category,
          points: pts,
          source: "tribe",
          tribeName,
        });
      }
    }
  }

  // User's own current slot assignments
  const mySlotByCastaway = new Map<string, number>();
  for (const row of myLineupRes.data ?? []) {
    if (row.castaway_id && row.slot_number !== null) {
      mySlotByCastaway.set(row.castaway_id, row.slot_number);
    }
  }

  // Assemble CastawayDirectoryItem array
  const directoryItems: CastawayDirectoryItem[] = (castawaysRes.data ?? []).map(
    (c) => {
      const exitInfo = exitByCastaway.get(c.id) ?? null;

      // Collapse episode-by-episode memberships into contiguous tribe spans
      const rawHistory = (membershipsByCastaway.get(c.id) ?? []).sort(
        (a, b) => a.episodeNumber - b.episodeNumber
      );
      const tribeHistory: CastawayTribeSpan[] = [];
      for (const entry of rawHistory) {
        // Don't show tribe memberships after a visible exit
        if (exitInfo && entry.episodeNumber > exitInfo.episodeNumber) continue;
        const t = tribeById.get(entry.tribeId);
        if (!t) continue;
        const last = tribeHistory[tribeHistory.length - 1];
        if (last && last.tribeId === t.id) {
          last.endEpisode = entry.episodeNumber;
        } else {
          tribeHistory.push({
            tribeId: t.id,
            tribeName: t.name,
            tribeColor: t.colorHex,
            startEpisode: entry.episodeNumber,
            endEpisode: entry.episodeNumber,
          });
        }
      }

      const latestSpan = tribeHistory[tribeHistory.length - 1] ?? null;
      const currentTribe = latestSpan
        ? {
            id: latestSpan.tribeId,
            name: latestSpan.tribeName,
            colorHex: latestSpan.tribeColor,
          }
        : null;

      const scoringLog = (logsByCastaway.get(c.id) ?? []).sort(
        (a, b) => b.episodeNumber - a.episodeNumber
      );

      let challengePoints = 0;
      let survivalPoints = 0;
      let twistPoints = 0;
      let manualPoints = 0;
      for (const item of scoringLog) {
        if (item.category === "challenge") challengePoints += item.points;
        else if (item.category === "survival") survivalPoints += item.points;
        else if (item.category === "twist") twistPoints += item.points;
        else manualPoints += item.points;
      }

      const totalPoints =
        challengePoints + survivalPoints + twistPoints + manualPoints;

      return {
        id: c.id,
        name: c.name,
        lastName: c.last_name,
        headshotUrl: c.headshot_url ?? null,
        status: exitInfo ? "eliminated" : "active",
        exitInfo,
        currentTribe,
        tribeHistory,
        totalPoints,
        challengePoints,
        survivalPoints,
        twistPoints,
        manualPoints,
        mySlotNumber: mySlotByCastaway.get(c.id) ?? null,
        scoringLog,
      };
    }
  );

  // Only show tribe filter chips that actually have castaways assigned
  const populatedTribeIds = new Set(
    directoryItems.map((c) => c.currentTribe?.id).filter(Boolean)
  );
  const filterableTribes = tribes.filter((t) => populatedTribeIds.has(t.id));

  return (
    <CastawaysDirectory
      seasonName={season.name}
      effectiveEpisodeCap={cap}
      latestScoredEpisode={session.latestScoredEpisode}
      spoilerShieldActive={session.spoilerShieldEnabled}
      tribes={filterableTribes}
      castaways={directoryItems}
    />
  );
}

function CastawaysSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-32 rounded bg-slate-200" />
          <div className="h-4 w-52 rounded bg-slate-200" />
        </div>
        <div className="h-6 w-24 rounded-full bg-slate-200" />
      </div>
      <div className="flex gap-2">
        <div className="h-9 w-20 rounded-full bg-slate-200" />
        <div className="h-9 w-24 rounded-full bg-slate-200" />
        <div className="h-9 w-28 rounded-full bg-slate-200" />
      </div>
      <div className="grid grid-cols-1 gap-2.5 min-[440px]:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="h-[76px] rounded-xl border border-slate-200 bg-white p-3"
          />
        ))}
      </div>
    </div>
  );
}

export default function CastawaysPage() {
  return (
    <Suspense fallback={<CastawaysSkeleton />}>
      <CastawaysDataLoader />
    </Suspense>
  );
}