import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AlertTriangle, Flame, ShieldCheck } from "lucide-react";
import { hashMagicToken, sanitizeTargetPath } from "@/lib/auth/magic";
import {
  createServerSupabaseClient,
  createServiceRoleClient,
} from "@/lib/supabase/server";

interface MagicPageProps {
  searchParams: Promise<{ token?: string; error?: string }>;
}

async function MagicTokenPreview({ searchParams }: MagicPageProps) {
  await connection();
  const { token, error } = await searchParams;

  if (error || !token) {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">
          This sign-in link isn&apos;t valid
        </h1>
        <p className="text-sm text-slate-600">
          {error === "expired"
            ? "This link has expired or already been used."
            : "Ask the commissioner for a fresh link or request a new one below."}
        </p>
        <Link
          href="/login"
          className="inline-flex w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Back to Sign In
        </Link>
      </div>
    );
  }

  const admin = createServiceRoleClient();
  const tokenHash = hashMagicToken(token);

  const { data: tokenRow } = await admin
    .from("magic_link_tokens")
    .select("id, user_id, target_path, expires_at, revoked_at, use_count, max_uses")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  const isExpired =
    !tokenRow ||
    tokenRow.revoked_at !== null ||
    tokenRow.use_count >= tokenRow.max_uses ||
    new Date(tokenRow.expires_at).getTime() <= Date.now();

  if (isExpired) {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">
          Link expired or already used
        </h1>
        <p className="text-sm text-slate-600">
          Magic links expire automatically for your security. Ask the
          commissioner to text you a fresh one-tap link.
        </p>
        <Link
          href="/login"
          className="inline-flex w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Go to Sign In
        </Link>
      </div>
    );
  }

  const { data: tokenOwner } = await admin
    .from("profiles")
    .select("display_name")
    .eq("id", tokenRow.user_id)
    .maybeSingle();

  const ownerName = tokenOwner?.display_name ?? "Player";
  const firstName = ownerName.split(" ")[0];
  const safeTarget = sanitizeTargetPath(tokenRow.target_path);

  // Check if visitor already has an active session cookie
  const serverSupabase = await createServerSupabaseClient();
  const {
    data: { user: currentUser },
  } = await serverSupabase.auth.getUser();

  // Zero extra taps if already signed in as the token owner
  if (currentUser && currentUser.id === tokenRow.user_id) {
    redirect(safeTarget);
  }

  let currentUserName: string | null = null;
  if (currentUser && currentUser.id !== tokenRow.user_id) {
    const { data: currentProfile } = await admin
      .from("profiles")
      .select("display_name")
      .eq("id", currentUser.id)
      .maybeSingle();
    currentUserName = currentProfile?.display_name ?? "another player";
  }

  return (
    <div className="space-y-5">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600">
          <Flame className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Welcome back, {firstName}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Tap below to sign in to Survivor Pool on this device.
        </p>
      </div>

      {currentUserName && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          You are currently signed in as <strong>{currentUserName}</strong>.
          Continuing will switch this device to <strong>{ownerName}</strong>.
        </div>
      )}

      <form action="/auth/magic/verify" method="POST">
        <input type="hidden" name="token" value={token} />
        <button
          type="submit"
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <ShieldCheck className="h-4 w-4" />
          {currentUserName
            ? `Switch to ${ownerName}`
            : `Continue as ${firstName}`}
        </button>
      </form>
    </div>
  );
}

export default function MagicAuthPage(props: MagicPageProps) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <Suspense
          fallback={
            <p className="text-center text-sm text-slate-500">
              Checking your sign-in link...
            </p>
          }
        >
          <MagicTokenPreview searchParams={props.searchParams} />
        </Suspense>
      </div>
    </div>
  );
}