import { Suspense } from "react";
import { ArrowDownRight, ArrowUpRight, Flame, Minus } from "lucide-react";
import { createServiceRoleClient } from "@/lib/supabase/server";

async function StandingsLeaderboard() {
  const supabase = createServiceRoleClient();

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
        No active season yet. Run <code>npx tsx scripts\seed.ts</code> to load demo data.
      </div>
    );
  }

  const { data: standings, error: standErr } = await supabase.rpc("get_standings", {
    p_season_id: season.id,
  });

  if (standErr) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Error computing standings: {standErr.message}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Standings
          </h1>
          <p className="text-sm text-slate-500">{season.name}</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
          <Flame className="h-3.5 w-3.5" />
          Live Ledger
        </span>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <ul className="divide-y divide-slate-100">
          {(standings ?? []).map((row) => {
            const rankDelta = Number(row.prev_rank) - Number(row.rank);
            const powerPct = Number(row.remaining_power_pct);

            return (
              <li
                key={row.user_id}
                className="flex items-center justify-between gap-3 px-4 py-3.5"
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