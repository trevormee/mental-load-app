"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isEmailAllowed } from "@/lib/auth/allowlist";
import { safeNextPath } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

export type LoginState =
  | { status: "idle" }
  | { status: "sent"; email: string }
  | { status: "error"; message: string; email?: string };

const emailSchema = z.email();

/** Origin the browser is using, so the magic link returns to the same host (PKCE cookie lives there). */
async function requestOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  if (host) return `${proto}://${host}`;
  throw new Error("Cannot determine request origin");
}

export async function sendMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const raw = String(formData.get("email") ?? "").trim();
  const parsed = emailSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", message: "Enter a valid email address.", email: raw };
  const email = parsed.data.toLowerCase();

  if (!isEmailAllowed(email)) {
    return { status: "error", message: "That email isn't set up for this app.", email };
  }

  const next = safeNextPath(String(formData.get("next") ?? ""));
  const origin = await requestOrigin();
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      // The email template appends &token_hash=…&type=email; /auth/confirm verifies it, so the
      // link works on any device (no PKCE cookie needed).
      emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}`,
      shouldCreateUser: true,
    },
  });

  if (error) {
    console.error("signInWithOtp failed", { status: error.status, code: error.code });
    const message =
      error.status === 429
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
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) {
    console.error("verifyOtp(code) failed", { status: error.status, code: error.code });
    return {
      status: "error",
      message: error.status === 429 ? "Too many tries. Wait a minute and try again." : "That code didn't work. It may have expired or been used. Check the newest email.",
    };
  }
  redirect(safeNextPath(String(formData.get("next") ?? "")));
}
