# CLAUDE.md — MindClear (repo: mental-load)

## What this project is
A household "mental load" app for two people: built-in calendar, five item types
(event, recurring, deadline, goal, backlog), lead-time prep steps, hats (categories),
a done log, fast capture, and daily/weekly/monthly/yearly newsletters.

**Full spec: `docs/SPEC.md`. Read it before starting any phase or making schema changes.**

## Stack
Next.js (App Router) + TypeScript strict · Supabase (Postgres, Auth, RLS) · Vercel ·
Anthropic Claude API · Resend · Tailwind · `rrule` · `date-fns-tz` · `chrono-node` · Vitest.

## How we work
- Build in the phases from `docs/SPEC.md` §10, in order. Finish and test a phase before
  starting the next. At the start of a session, say which phase/task you're picking up.
- Propose a short plan before large changes; ask before changing the database schema
  or adding a new dependency.
- Keep `docs/SPEC.md` up to date when a decision changes (note it in the relevant section).
- Commit in small, working increments with clear messages.

## Non-negotiable rules
1. **Deterministic core.** Dates, recurrence, prep-step math, and newsletter lists are plain,
   tested code. AI only (a) turns text into drafts and (b) writes newsletter summary prose.
   The app must work fully with `AI_ENABLED=false`.
2. **Never save AI output without user confirmation.**
3. **Secrets are server-only.** `ANTHROPIC_API_KEY`, `RESEND_API_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY` never appear in client code or `NEXT_PUBLIC_*` vars.
4. **RLS on every table**, deny by default. Write a policy test for each new table.
5. **Recurrence uses RRULE via the `rrule` library.** Do not hand-roll repeat logic.
6. **Timezone-correct.** Household timezone is `America/Chicago`. Store `timestamptz` /
   `date` properly; test across DST transitions (2nd Sunday of March, 1st Sunday of November).
7. **Occurrences are computed, not stored.** Only overrides and completions are stored.
8. **Log every AI call** to `ai_usage` and respect `AI_MONTHLY_BUDGET_USD`; fall back to
   non-AI behavior when over budget or on error.
9. Strip item notes from AI prompts unless the feature needs them.
10. Sharing columns (`household_id`, `visibility`, `assigned_to`) exist from Phase 1 even
    before the invite UI ships.

## Testing
- Vitest. Required coverage: RRULE expansion, prep-step dates, occurrence overrides,
  DST edge cases, newsletter builder output for each edition, heavy-week detection.
- Run tests before every commit.

## Models
- Fast capture & newsletter summaries: `claude-haiku-5-5`
- Syllabus extraction: `claude-sonnet-5-5`
- Use structured output (tool use / JSON schema) for anything that becomes an item draft.
  Always pass today's date and the household timezone in the prompt.

## Scheduling
One Vercel cron (Hobby = once per day, UTC): `0 11 * * *` → `/api/cron/daily`, protected by
`CRON_SECRET`. The job decides which editions to build based on the local date and is
idempotent.

## Status
Phase 1 complete (2026-11-10). Phase 2 built and live at https://mindclear.app (2026-11-17):
deploy, Resend SMTP, invites, iPhone home-screen app, Review (home page). Its "done when" is a
real week of use by both people. Next: Phase 3 (push, offline, .ics, email digests).
2026-11-19: hat palette/emoji icons, info-only hats/items, yearly Nth-weekday repeats, light/dark
theme, header gear, and the daily morning push (first Phase 3 piece; needs VAPID env vars in Vercel).
2026-11-28: same-day (0 days before) prep steps as day checklists; Settings default type/hat for new items.
2026-12-06: Checklist section (offset-0 steps, nested under the item, not on the calendar); a done
occurrence implies its prep/checklist done; per-section "Hide done" on Review.
Deploy notes: `git push` deploys; migrations need `npm run db:push`; email templates in
`supabase/templates/` must be pasted into the hosted project.

## Commands
Node 24 (`.nvmrc`, installed via nvm). Non-interactive shells must load nvm first:
`export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"` (otherwise `/usr/bin/node` v20 is used).

- `npm run dev` — Next.js dev server (http://localhost:3000)
- `npm test` — unit tests (Vitest, `src/**/*.test.ts`, runs with TZ=Asia/Tokyo on purpose)
- `npm run test:db` — RLS/policy tests against local Supabase (`tests/db/`; needs `npm run db:start`)
- `npm run typecheck` · `npm run lint`
- `npm run db:start` / `db:stop` — local Supabase in Docker (skips realtime/storage/edge/analytics to save RAM) (Studio: http://127.0.0.1:54323, Mailpit: :54324)
- `npm run db:reset` — rebuild local DB from `supabase/migrations/` + `supabase/seed.sql`
- `npm run db:types` — regenerate `src/lib/db/database.types.ts`
- `npm run db:push` — apply migrations to the hosted (linked) project (`--remote`; CLI v3 defaults to local)
- Never run two `next dev`/`next build` at once in this folder (shared `.next/` gets corrupted).
  If the user's dev server is running, test against it and skip `npm run build`.
