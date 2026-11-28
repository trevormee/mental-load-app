/** Routes reachable while signed out. Everything else requires a session. */
const PUBLIC_PATHS = [
  "/login",
  "/auth/callback",
  "/auth/confirm",
  "/install",
  // Home-screen install assets must load without a session.
  "/manifest.webmanifest",
  "/icon",
  "/apple-icon",
  // Service worker script (push notifications).
  "/sw.js",
  // Vercel cron; the route checks CRON_SECRET itself.
  "/api/cron",
];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Home: where sign-in, the app root and the home-screen icon land. */
export const DEFAULT_AFTER_LOGIN = "/review";

/**
 * Sanitizes a post-login redirect target so it can only point inside this app
 * (prevents open redirects like `?next=https://evil.com` or `?next=//evil.com`).
 */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return DEFAULT_AFTER_LOGIN;
  }
  if (/[\u0000-\u001f]/.test(next)) return DEFAULT_AFTER_LOGIN;
  if (isPublicPath(next.split(/[?#]/)[0]!)) return DEFAULT_AFTER_LOGIN;
  return next;
}
