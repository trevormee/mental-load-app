import { NextResponse, type NextRequest } from "next/server";
import { markJoined } from "@/lib/auth/joined";
import { safeNextPath } from "@/lib/auth/paths";
import { createClient } from "@/lib/supabase/server";

/**
 * Magic-link landing route. Supabase redirects here with `?code=` (PKCE); we exchange it
 * for a session cookie, then continue to `next`. The code verifier cookie was set when the
 * link was requested, so the link must be opened in the same browser.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      await markJoined(data.user);
      return NextResponse.redirect(new URL(next, origin));
    }
    console.error("exchangeCodeForSession failed", { status: error.status, code: error.code });
  }
  return NextResponse.redirect(new URL("/login?error=link", origin));
}
