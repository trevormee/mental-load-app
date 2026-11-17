"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { mayCreateAccount } from "@/lib/auth/allowlist";
import { markJoined } from "@/lib/auth/joined";
import { requestOrigin } from "@/lib/auth/origin";
import { safeNextPath } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

export type LoginState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "error"; message: string; email?: string };

const emailSchema = z.email();

export async function sendMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const raw = String(formData.get("email") ?? "").trim();
  const parsed = emailSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", message: "Enter a valid email address.", email: raw };
  const email = parsed.data.toLowerCase();


  const next = safeNextPath(String(formData.get("next") ?? ""));
  const origin = await requestOrigin();
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      // The email template appends &token_hash=…&type=email; /auth/confirm verifies it, so the
      // link works on any device (no PKCE cookie needed).
      emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}`,
      // Only allowlisted emails may *create* an account here; everyone else must already have
      // one (e.g. they were invited). Sign-ups are also disabled in the hosted project.
      shouldCreateUser: mayCreateAccount(email),
    },
  });

  if (error) {
    console.error("signInWithOtp failed", { status: error.status, code: error.code });
    const noAccount = error.code === "otp_disabled" || error.code === "signup_disabled" || error.status === 422;
    const message = noAccount
      ? "There's no MindClear account for that email. Ask someone in your household to invite you."
      : error.status === 429
        ? "Too many sign-in emails. Wait a minute and try again."
        : "Couldn't send the sign-in email. Try again.";
    return { status: "error", message, email };
  }
  return { status: "sent", email };
}

export type CodeState = { status: "idle" } | { status: "error"; message: string };

/**
 * Sign in by typing the code from the email. Needed for the iPhone home-screen app: it has its
 * own cookie jar, so tapping the email link (which opens Safari) wouldn't sign the app in.
 */
export async function verifyCode(_prev: CodeState, formData: FormData): Promise<CodeState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const code = String(formData.get("code") ?? "").replace(/\s+/g, "");
  if (!emailSchema.safeParse(email).success) return { status: "error", message: "Start over and enter your email." };
  if (!/^\d{6,10}$/.test(code)) return { status: "error", message: "Enter the code from the email (numbers only)." };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) {
    console.error("verifyOtp(code) failed", { status: error.status, code: error.code });
    return {
      status: "error",
      message: error.status === 429 ? "Too many tries. Wait a minute and try again." : "That code didn't work. It may have expired or been used. Check the newest email.",
    };
  }
  await markJoined(data.user);
  redirect(safeNextPath(String(formData.get("next") ?? "")));
}
