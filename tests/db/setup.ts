import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) {
  if (!process.env[k]) throw new Error(`${k} missing — run \`npm run db:start\` and fill in .env.local`);
}
if (!/127\.0\.0\.1|localhost/.test(process.env.NEXT_PUBLIC_SUPABASE_URL!)) {
  throw new Error("DB tests create and delete users; refusing to run against a non-local Supabase.");
}
