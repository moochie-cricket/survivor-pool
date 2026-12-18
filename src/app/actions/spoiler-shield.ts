"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentSession } from "@/lib/auth/session";
import {
  createServerSupabaseClient,
  createServiceRoleClient,
} from "@/lib/supabase/server";

export interface SpoilerShieldActionResult {
  ok: boolean;
  spoilerShieldEnabled: boolean;
  revealedThroughEpisode: number;
  latestScoredEpisode: number;
  effectiveEpisodeCap: number;
  message?: string;
}

async function persistUserSeasonSpoilerPref(params: {
  userId: string;
  seasonId: string;
  spoilerShieldEnabled: boolean;
  revealedThroughEpisode: number;
}) {
  const supabase = await createServerSupabaseClient();

  const { data: updated, error: updateError } = await supabase
    .from("user_season_prefs")
    .update({
      spoiler_shield_enabled: params.spoilerShieldEnabled,
      revealed_through_episode: params.revealedThroughEpisode,
    })
    .eq("user_id", params.userId)
    .eq("season_id", params.seasonId)
    .select("user_id");

  if (updateError) {
    throw updateError;
  }

  // Fallback for a freshly provisioned user without a prefs row yet
  if (!updated || updated.length === 0) {
    const admin = createServiceRoleClient();
    const { error: upsertError } = await admin.from("user_season_prefs").upsert(
      {
        user_id: params.userId,
        season_id: params.seasonId,
        is_active: true,
        spoiler_shield_enabled: params.spoilerShieldEnabled,
        revealed_through_episode: params.revealedThroughEpisode,
      },
      { onConflict: "user_id,season_id" }
    );
    if (upsertError) throw upsertError;
  }
}

const toggleSchema = z.object({
  enable: z.boolean(),
});

/**
 * Turning Shield ON freezes effective_episode_cap at latest_scored_episode - 1 (min 0).
 * Turning Shield OFF reveals all currently scored episodes.
 */
export async function toggleSpoilerShieldAction(
  enable: boolean
): Promise<SpoilerShieldActionResult> {
  const parsed = toggleSchema.safeParse({ enable });
  const session = await getCurrentSession();

  if (!parsed.success || !session || !session.activeSeasonId) {
    return {
      ok: false,
      spoilerShieldEnabled: session?.spoilerShieldEnabled ?? false,
      revealedThroughEpisode: session?.revealedThroughEpisode ?? 0,
      latestScoredEpisode: session?.latestScoredEpisode ?? 0,
      effectiveEpisodeCap: session?.effectiveEpisodeCap ?? 0,
      message: "Sign in to update Spoiler Shield preferences.",
    };
  }

  const nextEnabled = parsed.data.enable;
  const nextRevealed = nextEnabled
    ? Math.max(0, session.latestScoredEpisode - 1)
    : session.latestScoredEpisode;

  try {
    await persistUserSeasonSpoilerPref({
      userId: session.userId,
      seasonId: session.activeSeasonId,
      spoilerShieldEnabled: nextEnabled,
      revealedThroughEpisode: nextRevealed,
    });

    revalidatePath("/", "layout");

    return {
      ok: true,
      spoilerShieldEnabled: nextEnabled,
      revealedThroughEpisode: nextRevealed,
      latestScoredEpisode: session.latestScoredEpisode,
      effectiveEpisodeCap: nextRevealed,
    };
  } catch (err) {
    console.error("Failed to toggle Spoiler Shield:", err);
    return {
      ok: false,
      spoilerShieldEnabled: session.spoilerShieldEnabled,
      revealedThroughEpisode: session.revealedThroughEpisode,
      latestScoredEpisode: session.latestScoredEpisode,
      effectiveEpisodeCap: session.effectiveEpisodeCap,
      message: "Could not save Spoiler Shield state. Please try again.",
    };
  }
}

const revealSchema = z.object({
  targetEpisode: z.number().int().min(0).optional(),
});

/**
 * Advances revealed_through_episode by +1 (or to targetEpisode) while keeping
 * Spoiler Shield armed so future newly scored episodes stay hidden until revealed.
 */
export async function revealNextEpisodeAction(
  targetEpisode?: number
): Promise<SpoilerShieldActionResult> {
  const parsed = revealSchema.safeParse({ targetEpisode });
  const session = await getCurrentSession();

  if (!parsed.success || !session || !session.activeSeasonId) {
    return {
      ok: false,
      spoilerShieldEnabled: session?.spoilerShieldEnabled ?? false,
      revealedThroughEpisode: session?.revealedThroughEpisode ?? 0,
      latestScoredEpisode: session?.latestScoredEpisode ?? 0,
      effectiveEpisodeCap: session?.effectiveEpisodeCap ?? 0,
      message: "Sign in to reveal episodes.",
    };
  }

  const desired =
    parsed.data.targetEpisode !== undefined
      ? parsed.data.targetEpisode
      : session.effectiveEpisodeCap + 1;

  const nextRevealed = Math.max(
    0,
    Math.min(session.latestScoredEpisode, desired)
  );

  try {
    await persistUserSeasonSpoilerPref({
      userId: session.userId,
      seasonId: session.activeSeasonId,
      spoilerShieldEnabled: true,
      revealedThroughEpisode: nextRevealed,
    });

    revalidatePath("/", "layout");

    return {
      ok: true,
      spoilerShieldEnabled: true,
      revealedThroughEpisode: nextRevealed,
      latestScoredEpisode: session.latestScoredEpisode,
      effectiveEpisodeCap: nextRevealed,
    };
  } catch (err) {
    console.error("Failed to reveal episode:", err);
    return {
      ok: false,
      spoilerShieldEnabled: session.spoilerShieldEnabled,
      revealedThroughEpisode: session.revealedThroughEpisode,
      latestScoredEpisode: session.latestScoredEpisode,
      effectiveEpisodeCap: session.effectiveEpisodeCap,
      message: "Could not reveal episode. Please try again.",
    };
  }
}