import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { markJoined } from "@/lib/auth/joined";
import { safeNextPath } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

const OTP_TYPES: readonly EmailOtpType[] = ["email", "magiclink", "invite", "signup", "recovery", "email_change"];

/**
 * Email-link landing route (token_hash flow). Unlike /auth/callback (PKCE code), this
 * doesn't need a cookie from the browser that requested the link, so a link requested on a
 * laptop can be opened on a phone. Used by the magic-link and invite email templates.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNextPath(searchParams.get("next"));

  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) {
      await markJoined(data.user);
      return NextResponse.redirect(new URL(next, origin));
    }
    console.error("verifyOtp failed", { status: error.status, code: error.code });
  }
  return NextResponse.redirect(new URL("/login?error=link", origin));
}
