import { createServerSupabaseClient } from "@/lib/supabase/server";

export interface AppSession {
  userId: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
  activeSeasonId: string | null;
  spoilerShieldEnabled: boolean;
  revealedThroughEpisode: number;
  latestScoredEpisode: number;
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
    .select("id")
    .eq("is_active", true)
    .maybeSingle();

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

  return {
    userId: user.id,
    email: profile?.email ?? user.email ?? "",
    displayName: profile?.display_name ?? "Player",
    isAdmin: profile?.role === "admin",
    activeSeasonId: season?.id ?? null,
    spoilerShieldEnabled,
    revealedThroughEpisode,
    latestScoredEpisode,
  };
}