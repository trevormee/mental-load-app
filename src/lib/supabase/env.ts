// Public Supabase settings. These are safe in the browser (the anon key is limited by RLS).
// Referenced as literal `process.env.NEXT_PUBLIC_*` so Next.js can inline them.
export function supabaseUrl(): string {
  const v = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!v) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set (see .env.example)");
  return v;
}

export function supabaseAnonKey(): string {
  const v = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!v) throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is not set (see .env.example)");
  return v;
}
