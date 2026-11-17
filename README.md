# MindClear

(Repo/package name: `mental-load`.)

Household "mental load" app. See `docs/SPEC.md` (spec) and `CLAUDE.md` (working rules).

## What works
Live at **https://mindclear.app** (Vercel + hosted Supabase; email via Resend from
`login@mindclear.app`).

- **Phase 1:** sign-in, items (event, recurring, deadline, goal, backlog) with notes, prep
  steps and RRULE repeats, calendar (month/week/day/agenda), skip/move single dates,
  check-off + done log, goals with check-ins and a chart, hat editing, JSON export.
- **Phase 2:** online deployment, iPhone home-screen app (code sign-in), household invites,
  and the **Review** page (Today/Week/Month/Quarter/Year + next 30/60/90 days) as the home page.

User guide: `docs/USER_GUIDE.md`. Spec and roadmap: `docs/SPEC.md`.

## Deploying changes
- Code: `git push` (Vercel deploys `main`).
- Database: new files in `supabase/migrations/` → `npm run db:push` (hosted; asks for the DB password).
- Email templates: `supabase/templates/*.html` must be pasted into the hosted project
  (Authentication → Emails → Templates): **Magic Link** and **Invite user**.

## Setup
1. Node 24 (`nvm use`), then `npm install`
2. Install Docker Desktop with WSL integration (needed for local Supabase).
3. `npm run db:start`, then copy `.env.example` to `.env.local` and fill in the URL/keys from `npx supabase status`.
4. `npm run dev` → http://localhost:3000 (magic-link emails show up in Mailpit at http://127.0.0.1:54324).

Only run one `next dev` (or `next build`) at a time in this folder; they share `.next/`.

## Tests
`npm test` (unit) · `npm run test:db` (RLS; needs `npm run db:start`) · `npm run typecheck` · `npm run lint`
