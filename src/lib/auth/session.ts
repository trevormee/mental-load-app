import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * The signed-in user's id, verified server-side. Redirects to /login if there is none.
 * Middleware already guards routes; this is the second line of defense for pages/actions.
 */
export async function requireUserId(): Promise<{ userId: string; supabase: Awaited<ReturnType<typeof createClient>> }> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");
  return { userId, supabase };
}
