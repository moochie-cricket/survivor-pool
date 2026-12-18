import { Suspense } from "react";
import { createServiceRoleClient } from "@/lib/supabase/server";

async function SupabaseConnectionCard() {
  const supabase = createServiceRoleClient();
  const { data: seasons, error } = await supabase
    .from("seasons")
    .select("id, name, is_active")
    .order("created_at", { ascending: false });

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <h2 className="text-sm font-semibold text-slate-900">
        Supabase Connection Status
      </h2>
      {error ? (
        <p className="mt-1 text-sm text-red-600">
          Connection error: {error.message}
        </p>
      ) : (
        <p className="mt-1 text-sm text-emerald-700">
          Connected cleanly to Supabase. Seasons found:{" "}
          <span className="font-semibold">{seasons?.length ?? 0}</span>
        </p>
      )}
    </div>
  );
}

export default function StandingsPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Standings
        </h1>
        <p className="text-sm text-slate-500">
          Live leaderboard powered by your Supabase event ledger.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500 shadow-xs">
            Checking Supabase connection...
          </div>
        }
      >
        <SupabaseConnectionCard />
      </Suspense>
    </div>
  );
}