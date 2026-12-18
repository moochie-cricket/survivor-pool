import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hashMagicToken, sanitizeTargetPath } from "@/lib/auth/magic";
import { publicEnv } from "@/lib/env";
import { createServiceRoleClient } from "@/lib/supabase/server";

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 120; // 120 days

export async function POST(request: NextRequest) {
  // Basic CSRF Origin/Host check
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) {
        return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
    }
  }

  const formData = await request.formData();
  const rawToken = String(formData.get("token") ?? "").trim();
  if (!rawToken) {
    return NextResponse.redirect(new URL("/auth/magic?error=missing", request.url), 303);
  }

  const admin = createServiceRoleClient();
  const tokenHash = hashMagicToken(rawToken);
  const nowIso = new Date().toISOString();

  // 1. Validate token record
  const { data: tokenRow } = await admin
    .from("magic_link_tokens")
    .select("id, user_id, target_path, expires_at, revoked_at, use_count, max_uses")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (
    !tokenRow ||
    tokenRow.revoked_at !== null ||
    tokenRow.use_count >= tokenRow.max_uses ||
    new Date(tokenRow.expires_at).getTime() <= Date.now()
  ) {
    return NextResponse.redirect(new URL("/auth/magic?error=expired", request.url), 303);
  }

  // 2. Atomically increment use_count (optimistic lock prevents double redemption)
  const { data: consumed, error: consumeErr } = await admin
    .from("magic_link_tokens")
    .update({
      use_count: tokenRow.use_count + 1,
      last_used_at: nowIso,
    })
    .eq("id", tokenRow.id)
    .eq("use_count", tokenRow.use_count)
    .is("revoked_at", null)
    .select("id")
    .maybeSingle();

  if (consumeErr || !consumed) {
    return NextResponse.redirect(new URL("/auth/magic?error=expired", request.url), 303);
  }

  // 3. Look up user email and mint a one-time server OTP via Supabase Auth Admin
  const { data: profile } = await admin
    .from("profiles")
    .select("email")
    .eq("id", tokenRow.user_id)
    .maybeSingle();

  if (!profile?.email) {
    return NextResponse.redirect(new URL("/auth/magic?error=user_missing", request.url), 303);
  }

  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: profile.email,
  });

  const hashedOtp = linkData?.properties?.hashed_token;
  if (linkErr || !hashedOtp) {
    return NextResponse.redirect(new URL("/auth/magic?error=session_failed", request.url), 303);
  }

  // 4. Exchange internal OTP directly onto our 303 redirect response's cookies
  const safeTarget = sanitizeTargetPath(tokenRow.target_path);
  const response = NextResponse.redirect(new URL(safeTarget, request.url), 303);

  const supabase = createServerClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, {
              ...options,
              maxAge: SESSION_MAX_AGE_SECONDS,
              sameSite: "lax",
              secure: process.env.NODE_ENV === "production",
            });
          });
        },
      },
    }
  );

  const { error: verifyErr } = await supabase.auth.verifyOtp({
    token_hash: hashedOtp,
    type: "magiclink",
  });

  if (verifyErr) {
    return NextResponse.redirect(new URL("/auth/magic?error=session_failed", request.url), 303);
  }

  // Record last_active_at
  await admin
    .from("profiles")
    .update({ last_active_at: nowIso })
    .eq("id", tokenRow.user_id);

  return response;
}