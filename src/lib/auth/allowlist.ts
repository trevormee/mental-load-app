/**
 * Optional allowlist from `ALLOWED_EMAILS` (comma-separated): who may *create* an account from
 * the sign-in page. Unset or empty = anyone (local dev). Anyone who already has an account
 * (e.g. was invited) can always sign in.
 *
 * Defense in depth only: the real lock is "Allow new users to sign up" = off in the hosted
 * project (Authentication → Sign In / Providers). Invites use the admin API, so they still work.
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

/** May the sign-in page create a new account for this email? */
export const mayCreateAccount = (email: string, raw: string | undefined = process.env.ALLOWED_EMAILS) => isEmailAllowed(email, raw);
