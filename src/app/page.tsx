import { redirect } from "next/navigation";
import { Suspense } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  EyeOff,
  Flame,
  Minus,
} from "lucide-react";
import { getCurrentSession } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

async function StandingsLeaderboard() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  const supabase = await createServerSupabaseClient();

  const { data: season, error: seasonErr } = await supabase
    .from("seasons")
    .select("id, name")
    .eq("is_active", true)
    .maybeSingle();

  if (seasonErr) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Error loading season: {seasonErr.message}
      </div>
    );
  }

  if (!season) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        No active season yet.
      </div>
    );
  }

  const { data: standings, error: standErr } = await supabase.rpc(
    "get_standings",
    {
      p_season_id: season.id,
      p_max_episode_number: session.effectiveEpisodeCap,
    }
  );

  if (standErr) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Error computing standings: {standErr.message}
      </div>
    );
  }

  const isShieldHidingEpisodes =
    session.spoilerShieldEnabled &&
    session.effectiveEpisodeCap < session.latestScoredEpisode;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Standings
          </h1>
          <p className="text-sm text-slate-500">
            {season.name} ·{" "}
            {session.effectiveEpisodeCap === 0
              ? "Pre-Premiere"
              : `Through Ep ${session.effectiveEpisodeCap}`}
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold shrink-0 ${
            isShieldHidingEpisodes
              ? "border border-indigo-200 bg-indigo-50 text-indigo-800"
              : "bg-amber-50 text-amber-700"
          }`}
        >
          {isShieldHidingEpisodes ? (
            <>
              <EyeOff className="h-3.5 w-3.5" />
              Shielded (Ep {session.effectiveEpisodeCap})
            </>
          ) : (
            <>
              <Flame className="h-3.5 w-3.5" />
              Live Ledger
            </>
          )}
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <ul className="divide-y divide-slate-100">
          {(standings ?? []).map((row) => {
            const rankDelta = Number(row.prev_rank) - Number(row.rank);
            const powerPct = Number(row.remaining_power_pct);
            const isMe = row.user_id === session.userId;

            return (
              <li
                key={row.user_id}
                className={`flex items-center justify-between gap-3 px-4 py-3.5 ${
                  isMe ? "bg-amber-50/50" : ""
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex w-7 flex-col items-center shrink-0">
                    <span className="text-base font-bold text-slate-900 tabular-nums">
                      {row.rank}
                    </span>
                    <span className="flex items-center text-[10px] font-medium">
                      {rankDelta > 0 ? (
                        <span className="inline-flex items-center text-emerald-600">
                          <ArrowUpRight className="h-3 w-3" />
                          {rankDelta}
                        </span>
                      ) : rankDelta < 0 ? (
                        <span className="inline-flex items-center text-rose-600">
                          <ArrowDownRight className="h-3 w-3" />
                          {Math.abs(rankDelta)}
                        </span>
                      ) : (
                        <Minus className="h-3 w-3 text-slate-400" />
                      )}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {row.display_name}
                      {isMe && (
                        <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          You
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">
                      {row.open_slots_count}/{row.total_slots_count} slots open ·{" "}
                      <span
                        className={
                          powerPct < 85
                            ? "font-medium text-rose-600"
                            : "font-medium text-emerald-700"
                        }
                      >
                        {powerPct.toFixed(1)}% power
                      </span>
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-base font-bold text-slate-900 tabular-nums">
                    {Number(row.total_points).toFixed(1)}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    +{Number(row.last_episode_points).toFixed(1)} last ep
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export default function StandingsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 shadow-xs">
          Calculating standings from event ledger...
        </div>
      }
    >
      <StandingsLeaderboard />
    </Suspense>
  );
}