import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database.types";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

const email = process.argv[2];
const targetPath = process.argv[3] || "/";

if (!email) {
  console.error("Usage: npx tsx scripts\\mint-magic-link.ts <email> [targetPath]");
  process.exit(1);
}

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

async function main() {
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, display_name")
    .eq("email", email)
    .maybeSingle();

  if (error || !profile) {
    throw new Error(`No profile found for email: ${email}`);
  }

  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const { error: insertErr } = await supabase.from("magic_link_tokens").insert({
    user_id: profile.id,
    token_hash: tokenHash,
    purpose: "admin_sms",
    target_path: targetPath,
    max_uses: 1,
    expires_at: expiresAt,
  });
  if (insertErr) throw insertErr;

  console.log(`\nOne-Tap Magic Link for ${profile.display_name}:`);
  console.log(`http://localhost:3000/auth/magic?token=${rawToken}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});