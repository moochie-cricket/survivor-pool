import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getServiceRoleKey } from "@/lib/env";

const IMPERSONATE_COOKIE_NAME = "sp_impersonate";
const IMPERSONATE_TTL_MS = 1000 * 60 * 60 * 4; // 4 hours

function getSigningSecret(): string {
  const base = process.env.MAGIC_LINK_SECRET || getServiceRoleKey();
  return `sp-impersonation-v1:${base}`;
}

function computeHmac(
  adminUserId: string,
  targetUserId: string,
  expiresAtMs: number
): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(`${adminUserId}:${targetUserId}:${expiresAtMs}`)
    .digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

export async function setImpersonationCookie(
  adminUserId: string,
  targetUserId: string
): Promise<void> {
  const expiresAtMs = Date.now() + IMPERSONATE_TTL_MS;
  const sig = computeHmac(adminUserId, targetUserId, expiresAtMs);
  const value = `${targetUserId}.${expiresAtMs}.${sig}`;

  const cookieStore = await cookies();
  cookieStore.set(IMPERSONATE_COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(IMPERSONATE_TTL_MS / 1000),
  });
}

export async function clearImpersonationCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(IMPERSONATE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getImpersonatedUserId(
  adminUserId: string
): Promise<string | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(IMPERSONATE_COOKIE_NAME)?.value;
  if (!raw) return null;

  const parts = raw.split(".");
  if (parts.length !== 3) return null;

  const [targetUserId, expStr, providedSig] = parts;
  const expiresAtMs = Number(expStr);
  if (!targetUserId || !Number.isFinite(expiresAtMs)) return null;
  if (Date.now() > expiresAtMs) return null;

  const expectedSig = computeHmac(adminUserId, targetUserId, expiresAtMs);
  if (!safeEqualHex(providedSig, expectedSig)) return null;

  return targetUserId;
}