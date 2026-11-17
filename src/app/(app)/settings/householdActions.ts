"use server";

import { revalidatePath } from "next/cache";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireUserId } from "@/lib/auth/session";
import { isPendingInvite } from "@/lib/auth/joined";
import { DEFAULT_AFTER_LOGIN } from "@/lib/auth/paths";
import { requestOrigin } from "@/lib/auth/origin";
import { createAdminClient } from "@/lib/supabase/admin";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";

export type HouseholdResult = { ok: true; message: string } | { ok: false; message: string };

const inviteSchema = z.object({
  name: z.string().trim().max(60, "Keep the name under 60 characters"),
  email: z.email("Enter a valid email address").transform((e) => e.trim().toLowerCase()),
});

type Supabase = Awaited<ReturnType<typeof requireUserId>>["supabase"];

/** The caller's profile (name + household). */
async function me(supabase: Supabase, userId: string) {
  const { data, error } = await supabase.from("profiles").select("display_name, household_id").eq("id", userId).single();
  if (error) throw error;
  return data;
}

/**
 * Invite someone new into my household. Creates the invite row (RLS: my household, as me),
 * then asks Supabase Auth (admin API) to create their account and email them. The signup
 * trigger sees the pending invite and puts them in this household.
 */
export async function inviteMember(input: { name: string; email: string }): Promise<HouseholdResult> {
  const { userId, supabase } = await requireUserId();
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]!.message };
  const { name, email } = parsed.data;
  const admin = createAdminClient();

  // Exact match (Supabase stores emails lowercased; `ilike` would treat "_" as a wildcard).
  const existing = await admin.from("profiles").select("id").eq("email", email).limit(1);
  if (existing.error) return { ok: false, message: "Couldn't check that email. Try again." };
  if (existing.data.length) {
    return { ok: false, message: "That email already has a MindClear account. Joining an existing account to your household isn't supported yet." };
  }

  const profile = await me(supabase, userId);
  // Clear any earlier unsent/expired attempt for this email in my household.
  await supabase.from("household_invites").delete().eq("email", email).is("accepted_at", null);
  const inv = await supabase
    .from("household_invites")
    .insert({ household_id: profile.household_id, invited_by: userId, email })
    .select("id")
    .single();
  if (inv.error) {
    return {
      ok: false,
      message: inv.error.code === "23505" ? "That email already has a pending invite to another household." : "Couldn't create the invite.",
    };
  }

  const origin = await requestOrigin();
  const { error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(DEFAULT_AFTER_LOGIN)}`,
    data: { display_name: name || undefined, invited_by_name: profile.display_name },
  });
  if (error) {
    console.error("inviteUserByEmail failed", { status: error.status, code: error.code });
    await supabase.from("household_invites").delete().eq("id", inv.data.id);
    return { ok: false, message: error.status === 429 ? "Too many emails right now. Try again in a few minutes." : "Couldn't send the invite email. Try again." };
  }
  revalidatePath("/settings");
  return { ok: true, message: `Invite sent to ${email}.` };
}

/** A household member (not me) who hasn't signed in yet, or an error message. */
async function pendingMember(supabase: Supabase, userId: string, memberId: string) {
  if (memberId === userId) return { error: "That's you." } as const;
  // RLS: only returns profiles in my household.
  const { data: member } = await supabase.from("profiles").select("id, email").eq("id", memberId).maybeSingle();
  if (!member) return { error: "That person isn't in your household." } as const;
  const { data, error } = await createAdminClient().auth.admin.getUserById(memberId);
  if (error || !data.user) return { error: "Couldn't look up that account." } as const;
  if (!isPendingInvite(data.user)) return { error: "They've already joined." } as const;
  return { member } as const;
}

/** Re-send a sign-in email (code + button) to an invited member who hasn't signed in. */
export async function resendInvite(memberId: string): Promise<HouseholdResult> {
  const { userId, supabase } = await requireUserId();
  const found = await pendingMember(supabase, userId, memberId);
  if ("error" in found) return { ok: false, message: found.error! };
  // A session-less client so this doesn't touch the inviter's own auth cookies.
  const anon = createPlainClient(supabaseUrl(), supabaseAnonKey(), { auth: { persistSession: false, autoRefreshToken: false } });
  const origin = await requestOrigin();
  const { error } = await anon.auth.signInWithOtp({
    email: found.member.email,
    options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(DEFAULT_AFTER_LOGIN)}` },
  });
  if (error) {
    console.error("resend failed", { status: error.status, code: error.code });
    return { ok: false, message: error.status === 429 ? "Too many emails right now. Try again in a minute." : "Couldn't send the email." };
  }
  return { ok: true, message: `Sent a sign-in email to ${found.member.email}.` };
}

/** Cancel an invite: deletes the not-yet-used account and its invite. */
export async function cancelInvite(memberId: string): Promise<HouseholdResult> {
  const { userId, supabase } = await requireUserId();
  const found = await pendingMember(supabase, userId, memberId);
  if ("error" in found) return { ok: false, message: found.error! };
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(memberId);
  if (error) return { ok: false, message: "Couldn't cancel the invite." };
  await supabase.from("household_invites").delete().eq("email", found.member.email.toLowerCase());
  revalidatePath("/settings");
  revalidatePath("/", "layout");
  return { ok: true, message: "Invite canceled." };
}
