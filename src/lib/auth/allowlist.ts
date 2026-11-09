/**
 * Optional sign-in allowlist from `ALLOWED_EMAILS` (comma-separated). Unset or empty = anyone.
 *
 * This is a convenience check in the login action only; the anon key can still call
 * Supabase Auth directly. The real lock is turning off sign-ups in the hosted project once
 * both accounts exist (Authentication → Sign In / Providers → "Allow new users to sign up").
 */
export function parseAllowlist(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isEmailAllowed(email: string, raw: string | undefined = process.env.ALLOWED_EMAILS): boolean {
  const list = parseAllowlist(raw);
  return list.length === 0 || list.includes(email.trim().toLowerCase());
}
