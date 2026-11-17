# MindClear

(Repo/package name: `mental-load`.)

Household "mental load" app. See `docs/SPEC.md` (spec) and `CLAUDE.md` (working rules).

## What works (Phase 1)
Magic-link sign-in · items (event, recurring, deadline, goal, backlog) with notes, prep steps
and RRULE repeats · calendar (month/week/day/agenda, filters) · skip/move single dates ·
check-off + done log · goals with check-ins and a progress chart · hat editing ·
JSON export (Settings → Export; run it monthly, the free database plan has no backups).

## Setup
1. Node 24 (`nvm use`), then `npm install`
2. Install Docker Desktop with WSL integration (needed for local Supabase).
3. `npm run db:start`, then copy `.env.example` to `.env.local` and fill in the URL/keys from `npx supabase status`.
4. `npm run dev` → http://localhost:3000 (magic-link emails show up in Mailpit at http://127.0.0.1:54324).

Only run one `next dev` (or `next build`) at a time in this folder; they share `.next/`.

## Tests
`npm test` (unit) · `npm run test:db` (RLS; needs `npm run db:start`) · `npm run typecheck` · `npm run lint`
