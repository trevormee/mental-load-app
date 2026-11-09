# Mental Load

Household "mental load" app. See `docs/SPEC.md` (spec) and `CLAUDE.md` (working rules).

## Setup
1. Node 24 (`nvm use`), then `npm install`
2. Install Docker Desktop with WSL integration (needed for local Supabase).
3. `npm run db:start`, then copy `.env.example` to `.env.local` and fill in the URL/keys from `npx supabase status`.
4. `npm run dev` → http://localhost:3000 (magic-link emails show up in Mailpit at http://127.0.0.1:54324).
