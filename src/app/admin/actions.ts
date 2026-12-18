"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mintMagicLinkToken } from "@/lib/auth/magic";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export interface AdminActionResult {
  ok: boolean;
  message: string;
}

async function requireAdmin() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("You must be signed in.");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "admin") {
    throw new Error("Admin access required.");
  }

  return { supabase, adminId: user.id };
}

function revalidateAllViews() {
  revalidatePath("/admin");
  revalidatePath("/");
  revalidatePath("/board");
  revalidatePath("/castaways");
  revalidatePath("/insights");
}

// 1. Episode Status & Edit Lock Controls
const episodeStatusSchema = z.object({
  episodeId: z.string().uuid(),
  status: z.enum(["draft", "open", "locked", "scored"]),
  editsEnabled: z.boolean(),
});

export async function updateEpisodeState(
  input: z.infer<typeof episodeStatusSchema>
): Promise<AdminActionResult> {
  try {
    const parsed = episodeStatusSchema.parse(input);
    const { supabase } = await requireAdmin();

    const updatePayload: {
      status: string;
      edits_enabled: boolean;
      scored_at?: string | null;
    } = {
      status: parsed.status,
      edits_enabled: parsed.editsEnabled,
    };

    if (parsed.status === "scored") {
      updatePayload.scored_at = new Date().toISOString();
    }

    const { error } = await supabase
      .from("episodes")
      .update(updatePayload)
      .eq("id", parsed.episodeId);

    if (error) return { ok: false, message: error.message };

    revalidateAllViews();
    return {
      ok: true,
      message:
        parsed.status === "scored"
          ? "Episode published! Live standings and lockouts updated."
          : `Episode status updated to ${parsed.status}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to update episode.",
    };
  }
}

// 2. Tribe Scoring (with Sit-Out Exclusions)
const tribeScoreSchema = z.object({
  seasonId: z.string().uuid(),
  episodeId: z.string().uuid(),
  tribeId: z.string().uuid(),
  rubricId: z.string().uuid().nullable(),
  category: z.enum(["challenge", "survival", "twist", "manual"]),
  points: z.number().min(-999).max(999),
  label: z.string().trim().min(1).max(80),
  excludedCastawayIds: z.array(z.string().uuid()),
});

export async function postTribeScoreEvent(
  input: z.infer<typeof tribeScoreSchema>
): Promise<AdminActionResult> {
  try {
    const parsed = tribeScoreSchema.parse(input);
    const { supabase, adminId } = await requireAdmin();

    const { error } = await supabase.from("score_events").insert({
      season_id: parsed.seasonId,
      episode_id: parsed.episodeId,
      rubric_id: parsed.rubricId,
      category: parsed.category,
      target_type: "tribe",
      target_id: parsed.tribeId,
      points: parsed.points,
      excluded_castaway_ids: parsed.excludedCastawayIds,
      label: parsed.label,
      created_by: adminId,
    });

    if (error) return { ok: false, message: error.message };

    revalidateAllViews();
    return {
      ok: true,
      message: `Posted "${parsed.label}" (${parsed.points > 0 ? "+" : ""}${parsed.points} pts).`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to post tribe score.",
    };
  }
}

// 3. Individual Multi-Select Scoring (Batched Fan-Out)
const individualScoreSchema = z.object({
  seasonId: z.string().uuid(),
  episodeId: z.string().uuid(),
  castawayIds: z.array(z.string().uuid()).min(1),
  rubricId: z.string().uuid().nullable(),
  category: z.enum(["challenge", "survival", "twist", "manual"]),
  points: z.number().min(-999).max(999),
  label: z.string().trim().min(1).max(80),
});

export async function postIndividualScoreEvents(
  input: z.infer<typeof individualScoreSchema>
): Promise<AdminActionResult> {
  try {
    const parsed = individualScoreSchema.parse(input);
    const { supabase, adminId } = await requireAdmin();
    const batchId = crypto.randomUUID();

    const rows = parsed.castawayIds.map((castawayId) => ({
      season_id: parsed.seasonId,
      episode_id: parsed.episodeId,
      batch_id: batchId,
      rubric_id: parsed.rubricId,
      category: parsed.category,
      target_type: "castaway" as const,
      target_id: castawayId,
      points: parsed.points,
      excluded_castaway_ids: [] as string[],
      label: parsed.label,
      created_by: adminId,
    }));

    const { error } = await supabase.from("score_events").insert(rows);
    if (error) return { ok: false, message: error.message };

    revalidateAllViews();
    return {
      ok: true,
      message: `Posted "${parsed.label}" for ${rows.length} castaway${rows.length === 1 ? "" : "s"}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Failed to post individual scores.",
    };
  }
}

// 4. Record Castaway Exits (Multi-Boot Safe)
const recordExitsSchema = z.object({
  seasonId: z.string().uuid(),
  episodeId: z.string().uuid(),
  castawayIds: z.array(z.string().uuid()).min(1),
  exitType: z.enum([
    "voted_out",
    "medevac",
    "quit",
    "fire_making_loss",
    "ejected",
    "removed",
  ]),
});

export async function recordCastawayExits(
  input: z.infer<typeof recordExitsSchema>
): Promise<AdminActionResult> {
  try {
    const parsed = recordExitsSchema.parse(input);
    const { supabase, adminId } = await requireAdmin();

    const { data: existingExits } = await supabase
      .from("castaway_exits")
      .select("exit_order")
      .eq("episode_id", parsed.episodeId)
      .is("voided_at", null)
      .order("exit_order", { ascending: false })
      .limit(1);

    const startOrder = (existingExits?.[0]?.exit_order ?? 0) + 1;

    const rows = parsed.castawayIds.map((castawayId, idx) => ({
      season_id: parsed.seasonId,
      episode_id: parsed.episodeId,
      castaway_id: castawayId,
      exit_type: parsed.exitType,
      exit_order: startOrder + idx,
      created_by: adminId,
    }));

    const { error } = await supabase.from("castaway_exits").insert(rows);
    if (error) return { ok: false, message: error.message };

    revalidateAllViews();
    return {
      ok: true,
      message: `Recorded ${rows.length} exit${rows.length === 1 ? "" : "s"}. Downstream slot lockouts updated.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to record exit.",
    };
  }
}

// 5. Escape Hatch Manual Adjustment (Castaway, Tribe, or Direct User Override)
const manualAdjustmentSchema = z.object({
  seasonId: z.string().uuid(),
  episodeId: z.string().uuid(),
  targetType: z.enum(["castaway", "tribe", "user"]),
  targetId: z.string().uuid(),
  points: z.number().min(-999).max(999),
  label: z.string().trim().min(1).max(80),
});

export async function postManualAdjustment(
  input: z.infer<typeof manualAdjustmentSchema>
): Promise<AdminActionResult> {
  try {
    const parsed = manualAdjustmentSchema.parse(input);
    const { supabase, adminId } = await requireAdmin();

    const { error } = await supabase.from("score_events").insert({
      season_id: parsed.seasonId,
      episode_id: parsed.episodeId,
      rubric_id: null,
      category: "manual",
      target_type: parsed.targetType,
      target_id: parsed.targetId,
      points: parsed.points,
      excluded_castaway_ids: [] as string[],
      label: parsed.label,
      created_by: adminId,
    });

    if (error) return { ok: false, message: error.message };

    revalidateAllViews();
    return {
      ok: true,
      message: `Manual adjustment "${parsed.label}" posted.`,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error ? err.message : "Failed to post manual adjustment.",
    };
  }
}

// 6. Soft-Delete (Void) Score Event or Batch
export async function voidScoreEvent(params: {
  eventId?: string;
  batchId?: string;
}): Promise<AdminActionResult> {
  try {
    const { supabase } = await requireAdmin();
    const nowIso = new Date().toISOString();

    const query = params.batchId
      ? supabase
          .from("score_events")
          .update({ voided_at: nowIso })
          .eq("batch_id", params.batchId)
          .is("voided_at", null)
      : supabase
          .from("score_events")
          .update({ voided_at: nowIso })
          .eq("id", params.eventId ?? "")
          .is("voided_at", null);

    const { error } = await query;
    if (error) return { ok: false, message: error.message };

    revalidateAllViews();
    return { ok: true, message: "Score event voided. Standings recalculated." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to void event.",
    };
  }
}

// 7. Soft-Delete (Undo) Castaway Exit
export async function voidCastawayExit(
  exitId: string
): Promise<AdminActionResult> {
  try {
    const { supabase } = await requireAdmin();

    const { error } = await supabase
      .from("castaway_exits")
      .update({ voided_at: new Date().toISOString() })
      .eq("id", exitId)
      .is("voided_at", null);

    if (error) return { ok: false, message: error.message };

    revalidateAllViews();
    return {
      ok: true,
      message: "Exit undone! Castaway restored and affected slots unlocked.",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to undo exit.",
    };
  }
}

// 8. Instant Rescue Magic Link Generator (AUTH-3.6)
export async function generateAdminMagicLink(params: {
  userId: string;
  seasonId: string;
  targetPath?: string;
}): Promise<{ ok: boolean; path?: string; message: string }> {
  try {
    const { adminId } = await requireAdmin();

    const { rawToken } = await mintMagicLinkToken({
      userId: params.userId,
      seasonId: params.seasonId,
      purpose: "admin_sms",
      targetPath: params.targetPath ?? "/board",
      ttlHours: 24,
      maxUses: 1,
      createdByAdminId: adminId,
    });

    return {
      ok: true,
      path: `/auth/magic?token=${rawToken}`,
      message: "Fresh 24-hour link generated (prior active links revoked).",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Failed to mint link.",
    };
  }
}