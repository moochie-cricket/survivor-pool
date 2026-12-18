"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const saveLineupSchema = z.object({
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

export interface SaveLineupResult {
  ok: boolean;
  message: string;
  savedAt?: string;
}

export async function saveBoardLineup(
  input: z.infer<typeof saveLineupSchema>
): Promise<SaveLineupResult> {
  const parsed = saveLineupSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Invalid lineup payload." };
  }

  const { seasonId, episodeId, slots } = parsed.data;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "You must be signed in to save your board." };
  }

  // 1. Verify episode belongs to season and is still open for edits
  const { data: episodes, error: epErr } = await supabase
    .from("episodes")
    .select("id, episode_number, status, edits_enabled, lock_at")
    .eq("season_id", seasonId);

  if (epErr || !episodes) {
    return { ok: false, message: "Could not load episode schedule." };
  }

  const targetEp = episodes.find((e) => e.id === episodeId);
  if (!targetEp) {
    return { ok: false, message: "Episode not found for this season." };
  }

  if (
    targetEp.status !== "open" ||
    !targetEp.edits_enabled ||
    new Date(targetEp.lock_at).getTime() <= Date.now()
  ) {
    return {
      ok: false,
      message: `Episode ${targetEp.episode_number} is locked. Changes can no longer be saved.`,
    };
  }

  const epNumById = new Map(episodes.map((e) => [e.id, e.episode_number]));

  // 2. Load slot weights, castaways, exits, and user's locked slots in parallel
  const [weightsRes, castawaysRes, exitsRes, lockedRes] = await Promise.all([
    supabase
      .from("season_slot_weights")
      .select("slot_number")
      .eq("season_id", seasonId),
    supabase.from("castaways").select("id").eq("season_id", seasonId),
    supabase
      .from("castaway_exits")
      .select("castaway_id, episode_id, returned_in_episode_id")
      .eq("season_id", seasonId)
      .is("voided_at", null),
    supabase
      .from("v_user_locked_slots")
      .select(
        "slot_number, locked_in_episode_number, returned_in_episode_number, reopen_slot_on_return"
      )
      .eq("season_id", seasonId)
      .eq("user_id", user.id),
  ]);

  if (
    weightsRes.error ||
    castawaysRes.error ||
    exitsRes.error ||
    lockedRes.error
  ) {
    return { ok: false, message: "Could not verify board eligibility rules." };
  }

  // 3. Determine active (surviving) castaways for this episode
  const eliminatedIds = new Set<string>();
  for (const exit of exitsRes.data ?? []) {
    const exitEpNum = epNumById.get(exit.episode_id);
    const returnEpNum = exit.returned_in_episode_id
      ? epNumById.get(exit.returned_in_episode_id) ?? null
      : null;

    if (
      exitEpNum !== undefined &&
      exitEpNum < targetEp.episode_number &&
      (returnEpNum === null || returnEpNum > targetEp.episode_number)
    ) {
      eliminatedIds.add(exit.castaway_id);
    }
  }

  const activeCastawayIds = new Set(
    (castawaysRes.data ?? [])
      .map((c) => c.id)
      .filter((id) => !eliminatedIds.has(id))
  );

  // 4. Determine permanently locked vs. open slots for this episode
  const lockedSlotNumbers = new Set<number>();
  for (const lock of lockedRes.data ?? []) {
    if (
      lock.slot_number === null ||
      lock.locked_in_episode_number === null
    ) {
      continue;
    }
    const isStillLocked =
      lock.locked_in_episode_number < targetEp.episode_number &&
      (lock.reopen_slot_on_return === false ||
        lock.returned_in_episode_number === null ||
        lock.returned_in_episode_number > targetEp.episode_number);

    if (isStillLocked) {
      lockedSlotNumbers.add(lock.slot_number);
    }
  }

  const openSlotNumbers = new Set(
    (weightsRes.data ?? [])
      .map((w) => w.slot_number)
      .filter((n) => !lockedSlotNumbers.has(n))
  );

  // 5. Enforce 4-rule strict 1-to-1 bijection
  if (
    slots.length !== openSlotNumbers.size ||
    activeCastawayIds.size !== openSlotNumbers.size
  ) {
    return {
      ok: false,
      message: `Expected ${openSlotNumbers.size} open slots for ${activeCastawayIds.size} surviving castaways.`,
    };
  }

  const seenSlots = new Set<number>();
  const seenCastaways = new Set<string>();

  for (const entry of slots) {
    if (lockedSlotNumbers.has(entry.slotNumber)) {
      return {
        ok: false,
        message: `Slot #${entry.slotNumber} is permanently locked and cannot be edited.`,
      };
    }
    if (!openSlotNumbers.has(entry.slotNumber)) {
      return { ok: false, message: `Invalid slot #${entry.slotNumber}.` };
    }
    if (!activeCastawayIds.has(entry.castawayId)) {
      return {
        ok: false,
        message: "An eliminated or invalid castaway was included in your board.",
      };
    }
    if (seenSlots.has(entry.slotNumber)) {
      return { ok: false, message: `Duplicate assignment for slot #${entry.slotNumber}.` };
    }
    if (seenCastaways.has(entry.castawayId)) {
      return { ok: false, message: "A castaway cannot appear in more than one slot." };
    }
    seenSlots.add(entry.slotNumber);
    seenCastaways.add(entry.castawayId);
  }

  // 6. Persist lineup header & slots (governed by RLS)
  const nowIso = new Date().toISOString();
  const { data: lineup, error: lineupErr } = await supabase
    .from("episode_lineups")
    .upsert(
      {
        episode_id: episodeId,
        user_id: user.id,
        submitted_at: nowIso,
        submitted_by_user_id: user.id,
        source: "web",
        is_carry_over: false,
        is_auto_generated: false,
        entered_by_admin: false,
      },
      { onConflict: "episode_id,user_id" }
    )
    .select("id")
    .single();

  if (lineupErr || !lineup) {
    return {
      ok: false,
      message: lineupErr?.message ?? "Failed to save lineup header.",
    };
  }

  const { error: deleteErr } = await supabase
    .from("episode_lineup_slots")
    .delete()
    .eq("lineup_id", lineup.id);

  if (deleteErr) {
    return { ok: false, message: deleteErr.message };
  }

  const { error: insertErr } = await supabase
    .from("episode_lineup_slots")
    .insert(
      slots.map((entry) => ({
        lineup_id: lineup.id,
        slot_number: entry.slotNumber,
        castaway_id: entry.castawayId,
      }))
    );

  if (insertErr) {
    return { ok: false, message: insertErr.message };
  }

  revalidatePath("/board");
  revalidatePath("/");

  return {
    ok: true,
    message: `Episode ${targetEp.episode_number} picks saved.`,
    savedAt: nowIso,
  };
}

export async function revealThroughEpisode(
  seasonId: string,
  episodeNumber: number
): Promise<{ ok: boolean; message?: string }> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { ok: false, message: "Not signed in." };

  const { error } = await supabase
    .from("user_season_prefs")
    .update({ revealed_through_episode: episodeNumber })
    .eq("user_id", user.id)
    .eq("season_id", seasonId);

  if (error) return { ok: false, message: error.message };

  revalidatePath("/board");
  revalidatePath("/");
  return { ok: true };
}