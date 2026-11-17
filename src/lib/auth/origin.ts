import "server-only";
import { headers } from "next/headers";

/** Origin the browser is using (so emailed links come back to the same host). */
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  if (host) return `${proto}://${host}`;
  throw new Error("Cannot determine request origin");
}
