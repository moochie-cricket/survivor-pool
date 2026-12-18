import crypto from "node:crypto";
import { createServiceRoleClient } from "@/lib/supabase/server";

export function hashMagicToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function sanitizeTargetPath(path?: string | null): string {
  if (!path) return "/board";
  // Strictly allow only single-slash relative paths (blocks https://, //evil.com, etc.)
  if (path === "/" || /^\/[^/\\]/.test(path)) {
    return path;
  }
  return "/board";
}

export async function mintMagicLinkToken(params: {
  userId: string;
  seasonId?: string | null;
  purpose: "weekly_email" | "self_serve" | "admin_sms" | "email_reply";
  targetPath?: string;
  ttlHours?: number;
  maxUses?: number;
  createdByAdminId?: string | null;
}) {
  const admin = createServiceRoleClient();
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashMagicToken(rawToken);
  const targetPath = sanitizeTargetPath(params.targetPath);
  const expiresAt = new Date(
    Date.now() + (params.ttlHours ?? 24) * 60 * 60 * 1000
  ).toISOString();

  // Revoke prior active tokens when issuing an admin rescue link
  if (params.purpose === "admin_sms") {
    await admin
      .from("magic_link_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("user_id", params.userId)
      .is("revoked_at", null);
  }

  const { error } = await admin.from("magic_link_tokens").insert({
    user_id: params.userId,
    season_id: params.seasonId ?? null,
    token_hash: tokenHash,
    purpose: params.purpose,
    target_path: targetPath,
    max_uses: params.maxUses ?? 1,
    expires_at: expiresAt,
    created_by_admin_id: params.createdByAdminId ?? null,
  });

  if (error) throw error;

  return { rawToken, expiresAt, targetPath };
}