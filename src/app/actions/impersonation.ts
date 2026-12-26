"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  clearImpersonationCookie,
  setImpersonationCookie,
} from "@/lib/auth/impersonation";
import { getCurrentSession } from "@/lib/auth/session";
import { createServiceRoleClient } from "@/lib/supabase/server";

const startSchema = z.object({
  targetUserId: z.string().uuid(),
});

export async function startImpersonationAction(
  targetUserId: string
): Promise<{ ok: boolean; message?: string }> {
  const parsed = startSchema.safeParse({ targetUserId });
  const session = await getCurrentSession();

  if (!session || !session.isAdmin) {
    return { ok: false, message: "Admin access required." };
  }
  if (!parsed.success) {
    return { ok: false, message: "Invalid player ID." };
  }
  if (parsed.data.targetUserId === session.userId) {
    await clearImpersonationCookie();
    revalidatePath("/", "layout");
    return { ok: true };
  }

  const admin = createServiceRoleClient();
  const { data: target } = await admin
    .from("profiles")
    .select("id")
    .eq("id", parsed.data.targetUserId)
    .maybeSingle();

  if (!target) {
    return { ok: false, message: "Player not found." };
  }

  await setImpersonationCookie(session.userId, target.id);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function exitImpersonationAction(): Promise<{ ok: boolean }> {
  await clearImpersonationCookie();
  revalidatePath("/", "layout");
  return { ok: true };
}