import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  BoardEditor,
  type BoardCastaway,
  type BoardSlotItem,
} from "@/components/board/BoardEditor";
import { getCurrentSession } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function BoardDataLoader() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const supabase = await createServerSupabaseClient();

  const { data: season } = await supabase
    .from("seasons")
    .select("id, name, timezone")
    .eq("is_active", true)
    .maybeSingle();

  if (!season) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        No active season found.
      </div>
    );
  }

  const { data: episodes } = await supabase
    .from("episodes")
    .select("id, episode_number, title, lock_at, status, edits_enabled")
    .eq("season_id", season.id)
    .order("episode_number", { ascending: true });

  if (!episodes || episodes.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        No episodes scheduled for {season.name} yet.
      </div>
    );
  }

  // Pick the first open episode; otherwise fall back to the most recent episode
  const targetEpisode =
    episodes.find((ep) => ep.status === "open") ??
    episodes[episodes.length - 1];

  const isSpoilerBlocked =
    session.spoilerShieldEnabled &&
    session.effectiveEpisodeCap < session.latestScoredEpisode &&
    targetEpisode.episode_number > session.effectiveEpisodeCap;

  // Short-circuit BEFORE querying locked slots or future tribe memberships so
  // zero unrevealed eliminations serialize into the client payload.
  if (isSpoilerBlocked) {
    return (
      <BoardEditor
        seasonId={season.id}
        seasonName={season.name}
        seasonTimezone={season.timezone}
        episodeId={targetEpisode.id}
        episodeNumber={targetEpisode.episode_number}
        episodeTitle={targetEpisode.title}
        lockAt={targetEpisode.lock_at}
        canEdit={false}
        isInherited={false}
        isSpoilerBlocked={true}
        latestScoredEpisode={session.latestScoredEpisode}
        initialSlots={[]}
        castawaysById={{}}
      />
    );
  }

  const [
    weightsRes,
    castawaysRes,
    tribesRes,
    membershipsRes,
    effectiveRes,
    lockedRes,
  ] = await Promise.all([
    supabase
      .from("season_slot_weights")
      .select("slot_number, multiplier")
      .eq("season_id", season.id)
      .order("slot_number", { ascending: true }),
    supabase
      .from("castaways")
      .select("id, name, last_name")
      .eq("season_id", season.id)
      .order("last_name", { ascending: true }),
    supabase
      .from("tribes")
      .select("id, name, color_hex")
      .eq("season_id", season.id),
    supabase
      .from("tribe_memberships")
      .select("castaway_id, tribe_id")
      .eq("episode_id", targetEpisode.id),
    supabase
      .from("v_effective_lineups")
      .select("slot_number, castaway_id, is_inherited")
      .eq("episode_id", targetEpisode.id)
      .eq("user_id", session.userId),
    supabase
      .from("v_user_locked_slots")
      .select(
        "slot_number, locked_castaway_id, locked_in_episode_number, exit_type, returned_in_episode_number, reopen_slot_on_return"
      )
      .eq("season_id", season.id)
      .eq("user_id", session.userId),
  ]);

  const tribeById = new Map(
    (tribesRes.data ?? []).map((t) => [t.id, { name: t.name, color: t.color_hex }])
  );
  const tribeByCastawayId = new Map(
    (membershipsRes.data ?? []).map((m) => [m.castaway_id, tribeById.get(m.tribe_id)])
  );

  const castawaysById: Record<string, BoardCastaway> = {};
  for (const c of castawaysRes.data ?? []) {
    const tribe = tribeByCastawayId.get(c.id);
    castawaysById[c.id] = {
      id: c.id,
      name: c.name,
      lastName: c.last_name,
      tribeName: tribe?.name ?? null,
      tribeColor: tribe?.color ?? null,
    };
  }

  // Build locked slot lookup for targetEpisode
  const lockedBySlot = new Map<
    number,
    { castawayId: string; episodeNumber: number; exitType: string }
  >();
  for (const lock of lockedRes.data ?? []) {
    if (
      lock.slot_number === null ||
      lock.locked_castaway_id === null ||
      lock.locked_in_episode_number === null
    ) {
      continue;
    }
    const isLockedForEpisode =
      lock.locked_in_episode_number < targetEpisode.episode_number &&
      (lock.reopen_slot_on_return === false ||
        lock.returned_in_episode_number === null ||
        lock.returned_in_episode_number > targetEpisode.episode_number);

    if (isLockedForEpisode) {
      lockedBySlot.set(lock.slot_number, {
        castawayId: lock.locked_castaway_id,
        episodeNumber: lock.locked_in_episode_number,
        exitType: lock.exit_type ?? "voted_out",
      });
    }
  }

  const effectiveBySlot = new Map<number, string>();
  let isInherited = false;
  for (const row of effectiveRes.data ?? []) {
    if (row.slot_number !== null && row.castaway_id !== null) {
      effectiveBySlot.set(row.slot_number, row.castaway_id);
      if (row.is_inherited) isInherited = true;
    }
  }

  const assignedIds = new Set([
    ...Array.from(lockedBySlot.values()).map((l) => l.castawayId),
    ...Array.from(effectiveBySlot.values()),
  ]);
  const fallbackQueue = (castawaysRes.data ?? [])
    .map((c) => c.id)
    .filter((id) => !assignedIds.has(id));

  const initialSlots: BoardSlotItem[] = (weightsRes.data ?? []).map((w) => {
    const lockedInfo = lockedBySlot.get(w.slot_number);
    if (lockedInfo) {
      return {
        slotNumber: w.slot_number,
        multiplier: Number(w.multiplier),
        locked: true,
        castawayId: lockedInfo.castawayId,
        lockMeta: {
          episodeNumber: lockedInfo.episodeNumber,
          exitType: lockedInfo.exitType,
        },
      };
    }

    const castawayId =
      effectiveBySlot.get(w.slot_number) ?? fallbackQueue.shift() ?? "";
    return {
      slotNumber: w.slot_number,
      multiplier: Number(w.multiplier),
      locked: false,
      castawayId,
    };
  });

  const canEdit =
    targetEpisode.status === "open" &&
    targetEpisode.edits_enabled &&
    new Date(targetEpisode.lock_at).getTime() > Date.now();

  return (
    <BoardEditor
      seasonId={season.id}
      seasonName={season.name}
      seasonTimezone={season.timezone}
      episodeId={targetEpisode.id}
      episodeNumber={targetEpisode.episode_number}
      episodeTitle={targetEpisode.title}
      lockAt={targetEpisode.lock_at}
      canEdit={canEdit}
      isInherited={effectiveBySlot.size === 0 ? true : isInherited}
      isSpoilerBlocked={false}
      latestScoredEpisode={session.latestScoredEpisode}
      initialSlots={initialSlots}
      castawaysById={castawaysById}
    />
  );
}

export default function BoardPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-xs">
          Loading your Survivor board...
        </div>
      }
    >
      <BoardDataLoader />
    </Suspense>
  );
}