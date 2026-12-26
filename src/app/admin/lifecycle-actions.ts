"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { hashMagicToken } from "@/lib/auth/magic";
import { getCurrentSession } from "@/lib/auth/session";
import { createServiceRoleClient } from "@/lib/supabase/server";

async function requireAdmin() {
  const session = await getCurrentSession();
  if (!session || !session.isAdmin) {
    throw new Error("Admin authorization required.");
  }
  return session;
}

async function getEliminatedCastawaysBeforeEpisode(
  seasonId: string,
  targetEpisodeNumber: number
): Promise<Set<string>> {
  const admin = createServiceRoleClient();
  const [{ data: episodes }, { data: exits }] = await Promise.all([
    admin
      .from("episodes")
      .select("id, episode_number")
      .eq("season_id", seasonId),
    admin
      .from("castaway_exits")
      .select("episode_id, castaway_id, returned_in_episode_id")
      .eq("season_id", seasonId)
      .is("voided_at", null),
  ]);

  const epNumById = new Map(
    (episodes ?? []).map((e) => [e.id, e.episode_number])
  );
  const eliminated = new Set<string>();

  for (const ex of exits ?? []) {
    const exitEp = epNumById.get(ex.episode_id);
    if (exitEp === undefined || exitEp >= targetEpisodeNumber) continue;
    const retEp = ex.returned_in_episode_id
      ? epNumById.get(ex.returned_in_episode_id) ?? null
      : null;
    if (retEp !== null && retEp <= targetEpisodeNumber) continue;
    eliminated.add(ex.castaway_id);
  }
  return eliminated;
}

// ============================================================================
// 1. EPISODE LIFECYCLE ACTIONS
// ============================================================================

const createEpisodeSchema = z.object({
  seasonId: z.string().uuid(),
  episodeNumber: z.number().int().min(1).max(40),
  title: z.string().trim().max(100),
  lockAtIso: z.string().datetime(),
  status: z.enum(["draft", "open", "locked", "scored"]),
  editsEnabled: z.boolean(),
  inheritTribesFromPrevious: z.boolean().default(true),
});

export async function createEpisodeAction(
  input: z.infer<typeof createEpisodeSchema>
): Promise<{ ok: boolean; message: string; episodeNumber?: number }> {
  try {
    await requireAdmin();
    const parsed = createEpisodeSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: "Please check episode fields and lock date." };
    }

    const admin = createServiceRoleClient();
    const {
      seasonId,
      episodeNumber,
      title,
      lockAtIso,
      status,
      editsEnabled,
      inheritTribesFromPrevious,
    } = parsed.data;

    const { data: created, error: insertErr } = await admin
      .from("episodes")
      .insert({
        season_id: seasonId,
        episode_number: episodeNumber,
        title: title || `Episode ${episodeNumber}`,
        lock_at: lockAtIso,
        status,
        edits_enabled: editsEnabled,
      })
      .select("id, episode_number")
      .single();

    if (insertErr || !created) {
      return {
        ok: false,
        message: insertErr?.message ?? "Could not create episode.",
      };
    }

    let carriedCount = 0;

    // ADM-TRB-02: Automatically carry over living castaways from the latest prior episode
    if (inheritTribesFromPrevious && episodeNumber > 1) {
      const { data: prevEp } = await admin
        .from("episodes")
        .select("id")
        .eq("season_id", seasonId)
        .lt("episode_number", episodeNumber)
        .order("episode_number", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (prevEp) {
        const [{ data: prevMembers }, eliminated] = await Promise.all([
          admin
            .from("tribe_memberships")
            .select("tribe_id, castaway_id")
            .eq("episode_id", prevEp.id),
          getEliminatedCastawaysBeforeEpisode(seasonId, episodeNumber),
        ]);

        const toInsert = (prevMembers ?? [])
          .filter((m) => !eliminated.has(m.castaway_id))
          .map((m) => ({
            episode_id: created.id,
            tribe_id: m.tribe_id,
            castaway_id: m.castaway_id,
          }));

        if (toInsert.length > 0) {
          const { error: copyErr } = await admin
            .from("tribe_memberships")
            .insert(toInsert);
          if (!copyErr) carriedCount = toInsert.length;
        }
      }
    }

    revalidatePath("/", "layout");
    return {
      ok: true,
      episodeNumber: created.episode_number,
      message:
        carriedCount > 0
          ? `Created Episode ${created.episode_number} and carried over ${carriedCount} living castaways' tribe assignments.`
          : `Created Episode ${created.episode_number}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Action failed.",
    };
  }
}

const updateEpisodeSchema = z.object({
  episodeId: z.string().uuid(),
  title: z.string().trim().max(100),
  lockAtIso: z.string().datetime(),
  status: z.enum(["draft", "open", "locked", "scored"]),
  editsEnabled: z.boolean(),
});

export async function updateEpisodeAction(
  input: z.infer<typeof updateEpisodeSchema>
): Promise<{ ok: boolean; message: string }> {
  try {
    await requireAdmin();
    const parsed = updateEpisodeSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, message: "Invalid episode update fields." };
    }

    const admin = createServiceRoleClient();
    const { error } = await admin
      .from("episodes")
      .update({
        title: parsed.data.title || null,
        lock_at: parsed.data.lockAtIso,
        status: parsed.data.status,
        edits_enabled: parsed.data.editsEnabled,
      })
      .eq("id", parsed.data.episodeId);

    if (error) return { ok: false, message: error.message };

    revalidatePath("/", "layout");
    return { ok: true, message: "Episode settings updated." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Action failed.",
    };
  }
}

export async function carryOverTribesAction(params: {
  seasonId: string;
  targetEpisodeId: string;
  targetEpisodeNumber: number;
}): Promise<{ ok: boolean; message: string }> {
  try {
    await requireAdmin();
    const admin = createServiceRoleClient();

    const { data: prevEp } = await admin
      .from("episodes")
      .select("id, episode_number")
      .eq("season_id", params.seasonId)
      .lt("episode_number", params.targetEpisodeNumber)
      .order("episode_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!prevEp) {
      return { ok: false, message: "No previous episode found to copy from." };
    }

    const [{ data: prevMembers }, eliminated] = await Promise.all([
      admin
        .from("tribe_memberships")
        .select("tribe_id, castaway_id")
        .eq("episode_id", prevEp.id),
      getEliminatedCastawaysBeforeEpisode(
        params.seasonId,
        params.targetEpisodeNumber
      ),
    ]);

    const livingRows = (prevMembers ?? [])
      .filter((m) => !eliminated.has(m.castaway_id))
      .map((m) => ({
        episode_id: params.targetEpisodeId,
        tribe_id: m.tribe_id,
        castaway_id: m.castaway_id,
      }));

    // Replace memberships for targetEpisode cleanly
    const { error: delErr } = await admin
      .from("tribe_memberships")
      .delete()
      .eq("episode_id", params.targetEpisodeId);
    if (delErr) return { ok: false, message: delErr.message };

    if (livingRows.length > 0) {
      const { error: insErr } = await admin
        .from("tribe_memberships")
        .insert(livingRows);
      if (insErr) return { ok: false, message: insErr.message };
    }

    revalidatePath("/", "layout");
    return {
      ok: true,
      message: `Synced ${livingRows.length} living castaways from Episode ${prevEp.episode_number}.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Action failed.",
    };
  }
}

// ============================================================================
// 2. TRIBE LIFECYCLE ACTIONS
// ============================================================================

const createTribeSchema = z.object({
  seasonId: z.string().uuid(),
  name: z.string().trim().min(1).max(40),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  createdEpisodeNumber: z.number().int().min(1),
  isMergedTribe: z.boolean(),
});

export async function createTribeAction(
  input: z.infer<typeof createTribeSchema>
): Promise<{ ok: boolean; message: string; tribeId?: string }> {
  try {
    await requireAdmin();
    const parsed = createTribeSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        message: "Provide a tribe name and valid 6-digit hex color (e.g. #0EA5E9).",
      };
    }

    const admin = createServiceRoleClient();
    const { data, error } = await admin
      .from("tribes")
      .insert({
        season_id: parsed.data.seasonId,
        name: parsed.data.name,
        color_hex: parsed.data.colorHex.toUpperCase(),
        status: "active",
        created_episode_number: parsed.data.createdEpisodeNumber,
        is_merged_tribe: parsed.data.isMergedTribe,
      })
      .select("id, name")
      .single();

    if (error || !data) {
      return { ok: false, message: error?.message ?? "Could not create tribe." };
    }

    revalidatePath("/", "layout");
    return {
      ok: true,
      tribeId: data.id,
      message: `Created tribe "${data.name}".`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Action failed.",
    };
  }
}

export async function setTribeStatusAction(params: {
  tribeId: string;
  episodeId: string;
  nextStatus: "active" | "decommissioned";
}): Promise<{ ok: boolean; message: string }> {
  try {
    await requireAdmin();
    const admin = createServiceRoleClient();

    // ADM-TRB-05: Warn/block decommission if living castaways are still on this tribe in selectedEpisode
    if (params.nextStatus === "decommissioned") {
      const { data: ep } = await admin
        .from("episodes")
        .select("season_id, episode_number")
        .eq("id", params.episodeId)
        .maybeSingle();

      if (ep) {
        const [{ data: assigned }, eliminated] = await Promise.all([
          admin
            .from("tribe_memberships")
            .select("castaway_id")
            .eq("episode_id", params.episodeId)
            .eq("tribe_id", params.tribeId),
          getEliminatedCastawaysBeforeEpisode(ep.season_id, ep.episode_number),
        ]);

        const livingAssigned = (assigned ?? []).filter(
          (a) => !eliminated.has(a.castaway_id)
        );
        if (livingAssigned.length > 0) {
          return {
            ok: false,
            message: `${livingAssigned.length} living castaway(s) are still assigned to this tribe in Episode ${ep.episode_number}. Reassign them first.`,
          };
        }
      }
    }

    const { error } = await admin
      .from("tribes")
      .update({ status: params.nextStatus })
      .eq("id", params.tribeId);

    if (error) return { ok: false, message: error.message };

    revalidatePath("/", "layout");
    return {
      ok: true,
      message:
        params.nextStatus === "decommissioned"
          ? "Tribe decommissioned (historical episode data preserved)."
          : "Tribe reactivated.",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Action failed.",
    };
  }
}

export async function toggleCastawayTribeAction(params: {
  seasonId: string;
  episodeId: string;
  episodeNumber: number;
  tribeId: string;
  castawayId: string;
  assign: boolean;
  cascadeFutureEpisodes: boolean;
}): Promise<{ ok: boolean; message: string }> {
  try {
    await requireAdmin();
    const admin = createServiceRoleClient();

    const targetEpisodeIds = [params.episodeId];

    if (params.cascadeFutureEpisodes) {
      const { data: futureEps } = await admin
        .from("episodes")
        .select("id")
        .eq("season_id", params.seasonId)
        .gt("episode_number", params.episodeNumber)
        .neq("status", "scored");

      for (const ep of futureEps ?? []) {
        targetEpisodeIds.push(ep.id);
      }
    }

    // Remove castaway from any prior tribe in these episodes first
    const { error: delErr } = await admin
      .from("tribe_memberships")
      .delete()
      .in("episode_id", targetEpisodeIds)
      .eq("castaway_id", params.castawayId);

    if (delErr) return { ok: false, message: delErr.message };

    if (params.assign) {
      const { error: insErr } = await admin.from("tribe_memberships").insert(
        targetEpisodeIds.map((epId) => ({
          episode_id: epId,
          tribe_id: params.tribeId,
          castaway_id: params.castawayId,
        }))
      );
      if (insErr) return { ok: false, message: insErr.message };
    }

    revalidatePath("/", "layout");
    return { ok: true, message: "Tribe roster updated." };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Action failed.",
    };
  }
}

export async function bulkAssignLivingToTribeAction(params: {
  seasonId: string;
  episodeId: string;
  episodeNumber: number;
  tribeId: string;
  cascadeFutureEpisodes: boolean;
}): Promise<{ ok: boolean; message: string }> {
  try {
    await requireAdmin();
    const admin = createServiceRoleClient();

    const [{ data: allCastaways }, eliminated] = await Promise.all([
      admin.from("castaways").select("id").eq("season_id", params.seasonId),
      getEliminatedCastawaysBeforeEpisode(
        params.seasonId,
        params.episodeNumber
      ),
    ]);

    const livingIds = (allCastaways ?? [])
      .map((c) => c.id)
      .filter((id) => !eliminated.has(id));

    if (livingIds.length === 0) {
      return { ok: false, message: "No living castaways found." };
    }

    const targetEpisodeIds = [params.episodeId];
    if (params.cascadeFutureEpisodes) {
      const { data: futureEps } = await admin
        .from("episodes")
        .select("id")
        .eq("season_id", params.seasonId)
        .gt("episode_number", params.episodeNumber)
        .neq("status", "scored");

      for (const ep of futureEps ?? []) {
        targetEpisodeIds.push(ep.id);
      }
    }

    const { error: delErr } = await admin
      .from("tribe_memberships")
      .delete()
      .in("episode_id", targetEpisodeIds)
      .in("castaway_id", livingIds);

    if (delErr) return { ok: false, message: delErr.message };

    const rows = targetEpisodeIds.flatMap((epId) =>
      livingIds.map((castawayId) => ({
        episode_id: epId,
        tribe_id: params.tribeId,
        castaway_id: castawayId,
      }))
    );

    const { error: insErr } = await admin
      .from("tribe_memberships")
      .insert(rows);

    if (insErr) return { ok: false, message: insErr.message };

    revalidatePath("/", "layout");
    return {
      ok: true,
      message: `Assigned all ${livingIds.length} living castaways to the selected tribe.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Action failed.",
    };
  }
}

// ============================================================================
// 3. RESCUE LINK ISSUANCE & REVOCATION
// ============================================================================

export async function mintRescueLinkAction(params: {
  seasonId: string;
  targetUserId: string;
  targetPath?: string;
}): Promise<{ ok: boolean; url?: string; message: string }> {
  try {
    const session = await requireAdmin();
    const admin = createServiceRoleClient();

    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = hashMagicToken(rawToken);
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString(); // 24h

    const { error } = await admin.from("magic_link_tokens").insert({
      user_id: params.targetUserId,
      season_id: params.seasonId,
      token_hash: tokenHash,
      purpose: "admin_sms",
      target_path: params.targetPath ?? "/board",
      max_uses: 1,
      expires_at: expiresAt,
      created_by_admin_id: session.userId,
    });

    if (error) return { ok: false, message: error.message };

    const hdrs = await headers();
    const host = hdrs.get("x-forwarded-host") ?? hdrs.get("host") ?? "localhost:3000";
    const proto = hdrs.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
    const url = `${proto}://${host}/auth/magic?token=${rawToken}`;

    return {
      ok: true,
      url,
      message: "24-hour scanner-safe rescue link generated.",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Could not generate link.",
    };
  }
}

export async function revokeUserLinksAction(
  targetUserId: string
): Promise<{ ok: boolean; message: string }> {
  try {
    await requireAdmin();
    const admin = createServiceRoleClient();

    const { data, error } = await admin
      .from("magic_link_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("user_id", targetUserId)
      .is("revoked_at", null)
      .select("id");

    if (error) return { ok: false, message: error.message };

    const count = data?.length ?? 0;
    return {
      ok: true,
      message:
        count > 0
          ? `Revoked ${count} unused link(s). Active browser sessions remain signed in.`
          : "No active unused links found for this player.",
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : "Could not revoke links.",
    };
  }
}