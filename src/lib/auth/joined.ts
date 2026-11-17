import "server-only";
import type { User } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Has an invited person actually joined (signed in through the app at least once)?
 *
 * We can't use Supabase's `last_sign_in_at`/`email_confirmed_at`: sending a sign-in email to
 * an invited, never-signed-in user sets both. So the app stamps `app_metadata.joined_at` itself
 * on the first real sign-in (`markJoined`). Non-invited users (the household creator) never
 * count as pending.
 */
export function isPendingInvite(user: Pick<User, "invited_at" | "app_metadata">): boolean {
  return Boolean(user.invited_at) && !user.app_metadata?.joined_at;
}

/** Call after a successful sign-in. No-op unless this is an invited user's first one. */
export async function markJoined(user: User | null | undefined): Promise<void> {
  if (!user || !isPendingInvite(user)) return;
  const { error } = await createAdminClient().auth.admin.updateUserById(user.id, {
    app_metadata: { ...user.app_metadata, joined_at: new Date().toISOString() },
  });
  if (error) console.error("markJoined failed", { status: error.status, code: error.code });
}
