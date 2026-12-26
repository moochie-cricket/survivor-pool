"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import {
  createServerSupabaseClient,
  createServiceRoleClient,
} from "@/lib/supabase/server";

const saveBoardSchema = z.object({
  seasonId: z.string().uuid(),
  episodeId: z.string().uuid(),
  slots: z
    .array(
      z.object({
        slotNumber: z.number().int().positive(),
        castawayId: z.string().uuid(),
      })
    )
    .min(1),
});

export async function saveBoardLineup(input: {
  seasonId: string;
  episodeId: string;
  slots: Array<{ slotNumber: number; castawayId: string }>;
}): Promise<{ ok: boolean; message: string }> {
  const parsed = saveBoardSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid lineup payload." };
  }

  const session = await getCurrentSession();
  if (!session) {
    return { ok: false, message: "Please sign in first." };
  }

  const isAdminOverride = Boolean(
    session.isAdmin && session.impersonatingUserId
  );
  const targetUserId = session.effectiveUserId;
  const db = isAdminOverride
    ? createServiceRoleClient()
    : await createServerSupabaseClient();

  const { seasonId, episodeId, slots } = parsed.data;

  // 1. Verify episode and edit window (bypassed only during admin impersonation)
  const { data: episode, error: epErr } = await db
    .from("episodes")
    .select("id, season_id, episode_number, status, edits_enabled, lock_at")
    .eq("id", episodeId)
    .eq("season_id", seasonId)
    .maybeSingle();

  if (epErr || !episode) {
    return { ok: false, message: "Episode not found." };
  }

  if (!isAdminOverride) {
    const isBeforeLock = new Date(episode.lock_at).getTime() > Date.now();
    if (episode.status !== "open" || !episode.edits_enabled || !isBeforeLock) {
      return {
        ok: false,
        message: "This episode is locked and no longer accepts edits.",
      };
    }
  }

  // 2. Fetch season slots, castaways, exits before this episode, and locked slots
  const [weightsRes, castawaysRes, episodesRes, exitsRes, lockedRes] =
    await Promise.all([
      db
        .from("season_slot_weights")
        .select("slot_number")
        .eq("season_id", seasonId),
      db.from("castaways").select("id").eq("season_id", seasonId),
      db
        .from("episodes")
        .select("id, episode_number")
        .eq("season_id", seasonId),
      db
        .from("castaway_exits")
        .select("episode_id, castaway_id, returned_in_episode_id")
        .eq("season_id", seasonId)
        .is("voided_at", null),
      db
        .from("v_user_locked_slots")
        .select(
          "slot_number, locked_in_episode_number, returned_in_episode_number, reopen_slot_on_return"
        )
        .eq("season_id", seasonId)
        .eq("user_id", targetUserId),
    ]);

  const epNumById = new Map(
    (episodesRes.data ?? []).map((e) => [e.id, e.episode_number])
  );

  // Determine eliminated castaways strictly before this episode
  const eliminatedCastaways = new Set<string>();
  for (const ex of exitsRes.data ?? []) {
    const exitEp = epNumById.get(ex.episode_id);
    if (exitEp === undefined || exitEp >= episode.episode_number) continue;
    const retEp = ex.returned_in_episode_id
      ? epNumById.get(ex.returned_in_episode_id) ?? null
      : null;
    if (retEp !== null && retEp <= episode.episode_number) continue;
    eliminatedCastaways.add(ex.castaway_id);
  }

  const expectedActiveCastaways = new Set(
    (castawaysRes.data ?? [])
      .map((c) => c.id)
      .filter((id) => !eliminatedCastaways.has(id))
  );

  // Determine locked slots strictly before this episode
  const lockedSlotNumbers = new Set<number>();
  for (const lk of lockedRes.data ?? []) {
    if (lk.slot_number === null || lk.locked_in_episode_number === null) {
      continue;
    }
    const isLockedForEp =
      lk.locked_in_episode_number < episode.episode_number &&
      (lk.reopen_slot_on_return === false ||
        lk.returned_in_episode_number === null ||
        lk.returned_in_episode_number > episode.episode_number);
    if (isLockedForEp) {
      lockedSlotNumbers.add(lk.slot_number);
    }
  }

  const expectedOpenSlots = new Set(
    (weightsRes.data ?? [])
      .map((w) => w.slot_number)
      .filter((num) => !lockedSlotNumbers.has(num))
  );

  // 3. Enforce strict 1-to-1 bijection between open slots and active castaways
  const submittedSlots = new Set<number>();
  const submittedCastaways = new Set<string>();

  for (const item of slots) {
    if (!expectedOpenSlots.has(item.slotNumber)) {
      return {
        ok: false,
        message: `Slot #${item.slotNumber} is locked or invalid for Episode ${episode.episode_number}.`,
      };
    }
    if (!expectedActiveCastaways.has(item.castawayId)) {
      return {
        ok: false,
        message: "An eliminated or invalid castaway was included in your lineup.",
      };
    }
    if (submittedSlots.has(item.slotNumber)) {
      return { ok: false, message: `Duplicate slot #${item.slotNumber}.` };
    }
    if (submittedCastaways.has(item.castawayId)) {
      return { ok: false, message: "Each castaway may only appear once." };
    }
    submittedSlots.add(item.slotNumber);
    submittedCastaways.add(item.castawayId);
  }

  if (
    submittedSlots.size !== expectedOpenSlots.size ||
    submittedCastaways.size !== expectedActiveCastaways.size
  ) {
    return {
      ok: false,
      message: `Lineup must assign all ${expectedActiveCastaways.size} active castaways to all ${expectedOpenSlots.size} open slots.`,
    };
  }

  // 4. Upsert episode_lineups header and replace episode_lineup_slots
  const { data: lineupRow, error: lineupErr } = await db
    .from("episode_lineups")
    .upsert(
      {
        episode_id: episode.id,
        user_id: targetUserId,
        submitted_at: new Date().toISOString(),
        is_carry_over: false,
        entered_by_admin: isAdminOverride,
      },
      { onConflict: "episode_id,user_id" }
    )
    .select("id")
    .single();

  if (lineupErr || !lineupRow) {
    return {
      ok: false,
      message: `Failed to save lineup header: ${lineupErr?.message ?? "unknown error"}`,
    };
  }

  const { error: delErr } = await db
    .from("episode_lineup_slots")
    .delete()
    .eq("lineup_id", lineupRow.id);

  if (delErr) {
    return {
      ok: false,
      message: `Failed to clear prior slots: ${delErr.message}`,
    };
  }

  const { error: insErr } = await db.from("episode_lineup_slots").insert(
    slots.map((s) => ({
      lineup_id: lineupRow.id,
      slot_number: s.slotNumber,
      castaway_id: s.castawayId,
    }))
  );

  if (insErr) {
    return {
      ok: false,
      message: `Failed to save lineup slots: ${insErr.message}`,
    };
  }

  revalidatePath("/", "layout");

  return {
    ok: true,
    message: isAdminOverride
      ? `Saved Episode ${episode.episode_number} board for ${session.impersonatingDisplayName} (Admin Override).`
      : `Saved your Episode ${episode.episode_number} board!`,
  };
}

export async function revealThroughEpisode(
  seasonId: string,
  episodeNumber: number
): Promise<void> {
  const session = await getCurrentSession();
  if (!session) return;

  const supabase = await createServerSupabaseClient();
  const { data: updated } = await supabase
    .from("user_season_prefs")
    .update({
      spoiler_shield_enabled: true,
      revealed_through_episode: Math.max(0, episodeNumber),
    })
    .eq("user_id", session.userId)
    .eq("season_id", seasonId)
    .select("user_id");

  if (!updated || updated.length === 0) {
    const admin = createServiceRoleClient();
    await admin.from("user_season_prefs").upsert(
      {
        user_id: session.userId,
        season_id: seasonId,
        is_active: true,
        spoiler_shield_enabled: true,
        revealed_through_episode: Math.max(0, episodeNumber),
      },
      { onConflict: "user_id,season_id" }
    );
  }

  revalidatePath("/", "layout");
}