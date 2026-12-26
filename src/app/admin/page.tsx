import { redirect } from "next/navigation";
import { Suspense } from "react";
import type {
  AdminCastaway,
  AdminEpisode,
  AdminPlayer,
  AdminRubricItem,
  AdminTribe,
  LedgerEntry,
} from "@/components/admin/AdminConsole";
import { AdminWorkspace } from "@/components/admin/AdminWorkspace";
import type { GodModePlayer } from "@/components/admin/GodModeRosterPanel";
import type {
  TribeLifecycleCastaway,
  TribeLifecycleItem,
} from "@/components/admin/TribeManagerPanel";
import { getCurrentSession } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

interface AdminPageProps {
  searchParams: Promise<{ episode?: string }>;
}

async function AdminDataLoader({ searchParams }: AdminPageProps) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");
  if (!session.isAdmin) redirect("/");

  const { episode: episodeParam } = await searchParams;
  const supabase = await createServerSupabaseClient();

  const { data: season } = await supabase
    .from("seasons")
    .select("id, name, timezone")
    .eq("is_active", true)
    .maybeSingle();

  if (!season) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        No active season found.
      </div>
    );
  }

  const { data: rawEpisodes } = await supabase
    .from("episodes")
    .select("id, episode_number, title, status, edits_enabled, lock_at")
    .eq("season_id", season.id)
    .order("episode_number", { ascending: true });

  const episodes: AdminEpisode[] = (rawEpisodes ?? []).map((e) => ({
    id: e.id,
    episodeNumber: e.episode_number,
    title: e.title,
    status: e.status as AdminEpisode["status"],
    editsEnabled: e.edits_enabled,
    lockAt: e.lock_at,
  }));

  if (episodes.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        No episodes found for {season.name}.
      </div>
    );
  }

  const requestedEpNum = episodeParam ? Number(episodeParam) : null;
  const selectedEpisode =
    episodes.find((e) => e.episodeNumber === requestedEpNum) ??
    episodes.find((e) => e.status === "open" || e.status === "locked") ??
    episodes[episodes.length - 1];

  const epNumById = new Map(episodes.map((e) => [e.id, e.episodeNumber]));

  const [
    tribesRes,
    membershipsRes,
    castawaysRes,
    exitsRes,
    rubricRes,
    prefsRes,
    profilesRes,
    lineupsRes,
    eventsRes,
  ] = await Promise.all([
    supabase
      .from("tribes")
      .select(
        "id, name, color_hex, status, is_merged_tribe, created_episode_number"
      )
      .eq("season_id", season.id)
      .order("created_episode_number", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("tribe_memberships")
      .select("tribe_id, castaway_id")
      .eq("episode_id", selectedEpisode.id),
    supabase
      .from("castaways")
      .select("id, name, last_name")
      .eq("season_id", season.id)
      .order("name"),
    supabase
      .from("castaway_exits")
      .select(
        "id, episode_id, castaway_id, exit_type, returned_in_episode_id, created_at"
      )
      .eq("season_id", season.id)
      .is("voided_at", null)
      .order("created_at", { ascending: false }),
    supabase
      .from("scoring_rubric")
      .select("id, label, default_points, scope, category")
      .eq("season_id", season.id)
      .eq("is_active", true)
      .order("sort_order"),
    supabase
      .from("user_season_prefs")
      .select("user_id")
      .eq("season_id", season.id)
      .eq("is_active", true),
    supabase
      .from("profiles")
      .select("id, display_name, email, role, last_active_at"),
    supabase
      .from("episode_lineups")
      .select("user_id")
      .eq("episode_id", selectedEpisode.id),
    supabase
      .from("score_events")
      .select(
        "id, batch_id, target_type, target_id, points, label, excluded_castaway_ids, created_at"
      )
      .eq("episode_id", selectedEpisode.id)
      .is("voided_at", null)
      .order("created_at", { ascending: false }),
  ]);

  const tribeMembersMap = new Map<string, string[]>();
  const tribeIdByCastaway = new Map<string, string>();
  for (const m of membershipsRes.data ?? []) {
    const list = tribeMembersMap.get(m.tribe_id) ?? [];
    list.push(m.castaway_id);
    tribeMembersMap.set(m.tribe_id, list);
    tribeIdByCastaway.set(m.castaway_id, m.tribe_id);
  }

  const tribes: AdminTribe[] = (tribesRes.data ?? []).map((t) => ({
    id: t.id,
    name: t.name,
    colorHex: t.color_hex,
    status: t.status,
    memberIds: tribeMembersMap.get(t.id) ?? [],
  }));

  const lifecycleTribes: TribeLifecycleItem[] = (tribesRes.data ?? []).map(
    (t) => ({
      id: t.id,
      name: t.name,
      colorHex: t.color_hex,
      status: t.status,
      isMergedTribe: t.is_merged_tribe,
      createdEpisodeNumber: t.created_episode_number,
      memberIds: tribeMembersMap.get(t.id) ?? [],
    })
  );

  const tribeById = new Map(tribes.map((t) => [t.id, t]));

  const eliminatedBefore = new Set<string>();
  const exitedThisEp = new Set<string>();
  for (const ex of exitsRes.data ?? []) {
    const exNum = epNumById.get(ex.episode_id);
    const retNum = ex.returned_in_episode_id
      ? epNumById.get(ex.returned_in_episode_id) ?? null
      : null;
    if (exNum === undefined) continue;
    if (
      exNum < selectedEpisode.episodeNumber &&
      (retNum === null || retNum > selectedEpisode.episodeNumber)
    ) {
      eliminatedBefore.add(ex.castaway_id);
    } else if (exNum === selectedEpisode.episodeNumber) {
      exitedThisEp.add(ex.castaway_id);
    }
  }

  const castaways: AdminCastaway[] = (castawaysRes.data ?? []).map((c) => {
    const tId = tribeIdByCastaway.get(c.id);
    const tribe = tId ? tribeById.get(tId) : undefined;
    return {
      id: c.id,
      name: c.name,
      lastName: c.last_name,
      tribeName: tribe?.name ?? null,
      tribeColor: tribe?.colorHex ?? null,
      eliminatedBeforeEpisode: eliminatedBefore.has(c.id),
      exitedThisEpisode: exitedThisEp.has(c.id),
    };
  });

  const lifecycleCastaways: TribeLifecycleCastaway[] = (
    castawaysRes.data ?? []
  ).map((c) => {
    const tId = tribeIdByCastaway.get(c.id) ?? null;
    const tribe = tId ? tribeById.get(tId) : undefined;
    return {
      id: c.id,
      name: c.name,
      lastName: c.last_name,
      tribeId: tId,
      tribeName: tribe?.name ?? null,
      tribeColor: tribe?.colorHex ?? null,
      eliminatedBeforeEpisode: eliminatedBefore.has(c.id),
    };
  });

  const castawayById = new Map(castaways.map((c) => [c.id, c]));

  const rubric: AdminRubricItem[] = (rubricRes.data ?? []).map((r) => ({
    id: r.id,
    label: r.label,
    defaultPoints: Number(r.default_points),
    scope: r.scope as AdminRubricItem["scope"],
    category: r.category as AdminRubricItem["category"],
  }));

  const activeUserIds = new Set((prefsRes.data ?? []).map((p) => p.user_id));
  const submittedUserIds = new Set((lineupsRes.data ?? []).map((l) => l.user_id));

  const godModePlayers: GodModePlayer[] = (profilesRes.data ?? [])
    .filter((p) => activeUserIds.has(p.id))
    .map((p) => ({
      id: p.id,
      displayName: p.display_name,
      email: p.email,
      role: p.role,
      submittedForEpisode: submittedUserIds.has(p.id),
      lastActiveAt: p.last_active_at,
    }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));

  const players: AdminPlayer[] = godModePlayers.map((p) => ({
    id: p.id,
    displayName: p.displayName,
    email: p.email,
    role: p.role,
    submittedForEpisode: p.submittedForEpisode,
  }));
  const playerById = new Map(players.map((p) => [p.id, p]));

  const ledger: LedgerEntry[] = [];
  const seenBatches = new Set<string>();

  for (const ex of exitsRes.data ?? []) {
    if (ex.episode_id !== selectedEpisode.id) continue;
    const c = castawayById.get(ex.castaway_id);
    ledger.push({
      key: `exit-${ex.id}`,
      kind: "exit",
      exitId: ex.id,
      label: `${c?.name ?? "Castaway"} — ${ex.exit_type.replaceAll("_", " ")}`,
      detail: "Locks assigned slot starting next episode",
      points: null,
      createdAt: ex.created_at,
    });
  }

  const rawEvents = eventsRes.data ?? [];
  for (const ev of rawEvents) {
    if (ev.batch_id) {
      if (seenBatches.has(ev.batch_id)) continue;
      seenBatches.add(ev.batch_id);
      const batchRows = rawEvents.filter((r) => r.batch_id === ev.batch_id);
      const names = batchRows
        .map((r) => castawayById.get(r.target_id)?.name ?? "Castaway")
        .slice(0, 4);
      const extra =
        batchRows.length > 4 ? ` +${batchRows.length - 4} more` : "";
      ledger.push({
        key: `batch-${ev.batch_id}`,
        kind: "score",
        batchId: ev.batch_id,
        label: ev.label,
        detail: `${batchRows.length} castaways: ${names.join(", ")}${extra}`,
        points: Number(ev.points),
        createdAt: ev.created_at,
      });
    } else {
      let detail = "";
      if (ev.target_type === "tribe") {
        const tribe = tribeById.get(ev.target_id);
        const sitOuts = (ev.excluded_castaway_ids ?? []).length;
        detail = `Tribe: ${tribe?.name ?? "Unknown"}${
          sitOuts > 0 ? ` (${sitOuts} sat out)` : ""
        }`;
      } else if (ev.target_type === "castaway") {
        const c = castawayById.get(ev.target_id);
        detail = `Castaway: ${c?.name ?? "Unknown"}`;
      } else {
        const u = playerById.get(ev.target_id);
        detail = `Direct player override: ${u?.displayName ?? "Unknown"}`;
      }

      ledger.push({
        key: `ev-${ev.id}`,
        kind: "score",
        eventId: ev.id,
        label: ev.label,
        detail,
        points: Number(ev.points),
        createdAt: ev.created_at,
      });
    }
  }

  ledger.sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return (
    <AdminWorkspace
      seasonId={season.id}
      seasonName={season.name}
      seasonTimezone={season.timezone}
      currentAdminId={session.userId}
      episodes={episodes}
      selectedEpisode={selectedEpisode}
      tribes={tribes}
      lifecycleTribes={lifecycleTribes}
      castaways={castaways}
      lifecycleCastaways={lifecycleCastaways}
      rubric={rubric}
      players={players}
      godModePlayers={godModePlayers}
      ledger={ledger}
    />
  );
}

export default function AdminPage(props: AdminPageProps) {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-xs">
          Loading Admin Console...
        </div>
      }
    >
      <AdminDataLoader searchParams={props.searchParams} />
    </Suspense>
  );
}