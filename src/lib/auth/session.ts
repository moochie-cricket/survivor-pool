import { getImpersonatedUserId } from "@/lib/auth/impersonation";
import {
  createServerSupabaseClient,
  createServiceRoleClient,
} from "@/lib/supabase/server";

export interface AppSession {
  userId: string;
  effectiveUserId: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
  impersonatingUserId: string | null;
  impersonatingDisplayName: string | null;
  activeSeasonId: string | null;
  activeSeasonShortCode: string | null;
  spoilerShieldEnabled: boolean;
  revealedThroughEpisode: number;
  latestScoredEpisode: number;
  effectiveEpisodeCap: number;
}

export function computeEffectiveEpisodeCap(params: {
  spoilerShieldEnabled: boolean;
  revealedThroughEpisode: number;
  latestScoredEpisode: number;
}): number {
  const latest = Math.max(0, params.latestScoredEpisode);
  if (!params.spoilerShieldEnabled) {
    return latest;
  }
  return Math.max(0, Math.min(params.revealedThroughEpisode, latest));
}

export async function getCurrentSession(): Promise<AppSession | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("email, display_name, role")
    .eq("id", user.id)
    .maybeSingle();

  const { data: season } = await supabase
    .from("seasons")
    .select("id, short_code")
    .eq("is_active", true)
    .maybeSingle();

  const isAdmin = profile?.role === "admin";

  let impersonatingUserId: string | null = null;
  let impersonatingDisplayName: string | null = null;

  if (isAdmin) {
    const candidateId = await getImpersonatedUserId(user.id);
    if (candidateId && candidateId !== user.id) {
      const admin = createServiceRoleClient();
      const { data: targetProfile } = await admin
        .from("profiles")
        .select("id, display_name")
        .eq("id", candidateId)
        .maybeSingle();

      if (targetProfile) {
        impersonatingUserId = targetProfile.id;
        impersonatingDisplayName = targetProfile.display_name;
      }
    }
  }

  let spoilerShieldEnabled = false;
  let revealedThroughEpisode = 0;
  let latestScoredEpisode = 0;

  if (season) {
    const [{ data: prefs }, { data: latestEp }] = await Promise.all([
      supabase
        .from("user_season_prefs")
        .select("spoiler_shield_enabled, revealed_through_episode")
        .eq("user_id", user.id)
        .eq("season_id", season.id)
        .maybeSingle(),
      supabase
        .from("episodes")
        .select("episode_number")
        .eq("season_id", season.id)
        .eq("status", "scored")
        .order("episode_number", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    latestScoredEpisode = latestEp?.episode_number ?? 0;
    spoilerShieldEnabled = prefs?.spoiler_shield_enabled ?? false;
    revealedThroughEpisode =
      prefs?.revealed_through_episode ?? latestScoredEpisode;
  }

  const effectiveEpisodeCap = computeEffectiveEpisodeCap({
    spoilerShieldEnabled,
    revealedThroughEpisode,
    latestScoredEpisode,
  });

  return {
    userId: user.id,
    effectiveUserId: impersonatingUserId ?? user.id,
    email: profile?.email ?? user.email ?? "",
    displayName: profile?.display_name ?? "Player",
    isAdmin,
    impersonatingUserId,
    impersonatingDisplayName,
    activeSeasonId: season?.id ?? null,
    activeSeasonShortCode: season?.short_code ?? null,
    spoilerShieldEnabled,
    revealedThroughEpisode,
    latestScoredEpisode,
    effectiveEpisodeCap,
  };
}