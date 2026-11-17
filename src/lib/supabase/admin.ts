import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/database.types";
import { supabaseUrl } from "./env";

/**
 * Service-role client: bypasses RLS. SERVER ONLY (the `server-only` import makes the build fail
 * if this is ever pulled into browser code). Use only for things RLS can't do — the Auth admin
 * API (invites) — and always scope by the caller's household yourself.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createClient<Database>(supabaseUrl(), key, { auth: { persistSession: false, autoRefreshToken: false } });
}
