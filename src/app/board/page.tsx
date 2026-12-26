import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ShieldAlert } from "lucide-react";
import {
  BoardEditor,
  type BoardCastaway,
  type BoardSlotItem,
} from "@/components/board/BoardEditor";
import { getCurrentSession } from "@/lib/auth/session";
import {
  createServerSupabaseClient,
  createServiceRoleClient,
} from "@/lib/supabase/server";

interface BoardPageProps {
  searchParams: Promise<{ episode?: string }>;
}

async function BoardDataLoader({ searchParams }: BoardPageProps) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const { episode: episodeParam } = await searchParams;
  const isImpersonating = Boolean(
    session.isAdmin && session.impersonatingUserId
  );
  const targetUserId = session.effectiveUserId;

  // Use Service Role when impersonating so RLS does not hide another user's pre-lock board
  const db = isImpersonating
    ? createServiceRoleClient()
    : await createServerSupabaseClient();

  const { data: season } = await db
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

  const { data: episodes } = await db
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

  const requestedEpNum =
    isImpersonating && episodeParam ? Number(episodeParam) : null;
  const targetEpisode =
    (requestedEpNum
      ? episodes.find((ep) => ep.episode_number === requestedEpNum)
      : null) ??
    episodes.find((ep) => ep.status === "open") ??
    episodes[episodes.length - 1];

  const isSpoilerBlocked =
    !isImpersonating &&
    session.spoilerShieldEnabled &&
    session.effectiveEpisodeCap < session.latestScoredEpisode &&
    targetEpisode.episode_number > session.effectiveEpisodeCap;

  if (isSpoilerBlocked) {
    return (
      <BoardEditor
        key={`blocked-${targetEpisode.id}`}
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
    db
      .from("season_slot_weights")
      .select("slot_number, multiplier")
      .eq("season_id", season.id)
      .order("slot_number", { ascending: true }),
    db
      .from("castaways")
      .select("id, name, last_name")
      .eq("season_id", season.id)
      .order("last_name", { ascending: true }),
    db
      .from("tribes")
      .select("id, name, color_hex")
      .eq("season_id", season.id),
    db
      .from("tribe_memberships")
      .select("castaway_id, tribe_id")
      .eq("episode_id", targetEpisode.id),
    db
      .from("v_effective_lineups")
      .select("slot_number, castaway_id, is_inherited")
      .eq("episode_id", targetEpisode.id)
      .eq("user_id", targetUserId),
    db
      .from("v_user_locked_slots")
      .select(
        "slot_number, locked_castaway_id, locked_in_episode_number, exit_type, returned_in_episode_number, reopen_slot_on_return"
      )
      .eq("season_id", season.id)
      .eq("user_id", targetUserId),
  ]);

  const tribeById = new Map(
    (tribesRes.data ?? []).map((t) => [
      t.id,
      { name: t.name, color: t.color_hex },
    ])
  );
  const tribeByCastawayId = new Map(
    (membershipsRes.data ?? []).map((m) => [
      m.castaway_id,
      tribeById.get(m.tribe_id),
    ])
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
    isImpersonating ||
    (targetEpisode.status === "open" &&
      targetEpisode.edits_enabled &&
      new Date(targetEpisode.lock_at).getTime() > Date.now());

  return (
    <div className="space-y-4">
      {isImpersonating && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
            <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0" />
            <span>
              God Mode Override — Editing{" "}
              {session.impersonatingDisplayName}&apos;s Board (Lock deadlines
              bypassed)
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {episodes.map((ep) => {
              const active = ep.id === targetEpisode.id;
              return (
                <Link
                  key={ep.id}
                  href={`/board?episode=${ep.episode_number}`}
                  className={`inline-flex min-h-[34px] items-center rounded-full border px-3 text-xs font-semibold shrink-0 transition-colors ${
                    active
                      ? "border-amber-700 bg-amber-700 text-white"
                      : "border-amber-200 bg-white text-amber-900 hover:bg-amber-100"
                  }`}
                >
                  Ep {ep.episode_number} ({ep.status})
                </Link>
              );
            })}
          </div>
        </div>
      )}

      <BoardEditor
        key={`${targetUserId}-${targetEpisode.id}`}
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
    </div>
  );
}

export default function BoardPage(props: BoardPageProps) {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-xs">
          Loading Survivor board...
        </div>
      }
    >
      <BoardDataLoader searchParams={props.searchParams} />
    </Suspense>
  );
}