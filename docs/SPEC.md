# Mental Load — Product & Technical Spec

> Status: v1 (Nov 2026). **Phase 1 complete (2026-11-10).** This is the source of truth for what we're building.
> Update it when decisions change. Claude Code: read this before starting any phase.

---

## 1. What this is

A personal "mental load" app for a household of two. It holds everything that has to be
remembered — appointments, deadlines, recurring chores, goals, someday tasks — and turns it
into **newsletters** (daily / weekly / monthly / yearly) so nothing lives only in someone's head.

**Primary user:** full-time worker, part-time student, homeowner, owns a dog and a cat.
**Second user:** his fiancée, sharing a household calendar.

### Guiding principles

1. **Lead time is the point.** An item isn't just its date — it's the prep before it.
2. **Deterministic core, AI on top.** Dates, repeats, reminders, and newsletter lists are plain
   code and always correct. AI only parses text into drafts and writes summary prose.
   The app must be fully usable with AI turned off.
3. **Nothing AI-generated is saved without the user confirming it.**
4. **Built-in calendar.** No external calendar sync in v1 (TimeTree's API was shut down in
   Dec 2023; Google sync is deferred).
5. **Web first, phone later.** Responsive web app now, installable PWA on iPhone later.
6. **Stay on free tiers** wherever reasonable (see §11).

---

## 2. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript (strict) | Server routes hold all secrets |
| Hosting | Vercel (Hobby/free) | One daily cron (see §8) |
| DB + Auth | Supabase (Postgres, Auth, Row-Level Security) | Email magic-link login |
| AI | Anthropic Claude API | `claude-haiku-5-5` default; `claude-sonnet-5-5` for syllabus extraction |
| Email | Resend (free: 3,000/mo, 100/day) | Optional delivery channel |
| Recurrence | `rrule` (RFC 5545 RRULE) | Never hand-roll repeat logic |
| Dates/TZ | `date-fns` + `date-fns-tz` (or Temporal polyfill) | Household timezone `America/Chicago` |
| NL date fallback | `chrono-node` | Free parsing when AI is off/fails |
| Calendar UI | FullCalendar 6 (React; MIT packages only) | Month / week / day / list views; fed our own computed occurrences — its recurrence features are not used |
| Validation | `zod` | Server action / API input validation |
| Styling | Tailwind CSS | Mobile-first layouts |
| Tests | Vitest | Required for recurrence, prep math, newsletter builder |

---

## 3. Core concepts

### 3.1 Item vs. occurrence

- An **item** is a definition: "Flea & tick meds — monthly on the 1st."
- An **occurrence** is one dated instance of it: "Flea & tick meds — Dec 1, 2026."
- Occurrences are **computed** (expanded from the item's date/RRULE for a date range), not
  stored. Only exceptions (skipped/moved occurrences) and completions are stored.

### 3.1a Occurrence engine conventions (Phase 1)

Implemented in `src/lib/occurrences/` (pure, tested).
- RRULEs are expanded on floating calendar dates (no TZID); `start_date` is always DTSTART
  (any DTSTART/TZID inside the stored rule is ignored). Wall-clock times are attached
  afterwards and resolved in the household timezone, so a 9:00 item stays at 9:00 local
  across DST.
- `rrule_until` is inclusive; if the rule also has UNTIL, the earlier one wins.
- `BYMONTHDAY=31` skips short months (RFC 5545); "last day of month" is `BYMONTHDAY=-1`.
- A time in the spring-forward gap (e.g. 02:30 on DST start day) moves forward to 03:30.
- A single-day item whose end time is ≤ its start time ends the next day (22:00–01:00).
- A multi-day occurrence is in a range if any of its days overlap it.
- A time-only move keeps the original duration.

### 3.2 Item types

| Type | Has date? | Has time? | Repeats? | Example |
|---|---|---|---|---|
| `event` | yes | optional | no | Dentist, Nov 12, 2pm. Trips can span multiple days. |
| `recurring` | yes (start) | optional | yes (RRULE) | Flea & tick meds monthly; HVAC filter every 3 months |
| `deadline` | yes (due date) | no | optional (e.g. yearly renewal) | Home insurance renewal; tuition payment |
| `goal` | period-based | no | check-in cadence | Lose 4 lbs/month |
| `backlog` | no | no | no | Fix the fence; research a new vet |

A backlog item can be **scheduled** later, which converts it to an event or deadline.

### 3.3 Prep steps (lead time)

Any dated item can have zero or more **prep steps**, each with an offset before the
occurrence date:

- Halloween (Oct 31) → "Buy candy & decorations" (7 days before)
- Insurance renewal → "Shop quotes" (45 days before), "Decide & renew" (14 days before)
- Exam → "Start studying" (7 days before)

Each prep step produces its own computed occurrence (`occurrence_date - offset_days`), shows on
the calendar and in newsletters, and is checked off separately from the main item.

*Added 2026-11-28:* `offset_days` may be **0** ("on the day"), which makes the steps a checklist
for the occurrence date itself (e.g. a monthly "Financial check-in" with "Check bank charges",
"Check savings balance"). Steps keep the order they were entered in (`prep_steps.sort_order`).

*Changed 2026-12-06:*
- Offset-0 steps are called the **Checklist** and have their own editor section. They are never
  separate calendar entries (`CalendarEntry.kind = "checklist"`). They are shown under their
  occurrence: in Review rows, the calendar popup (title shows "(done/total)"), the item page and
  the morning push ("2 of 3 to check").
- **A done occurrence implies its prep steps and checklist are done** (computed,
  `doneWithParent`; no completion rows are written, so undoing the occurrence restores them).
  They show "✓ Done with item" (no separate undo), and the prep steps leave the calendar.
- Needs attention includes a past date whose checklist is unfinished, even when the item is info only.
- Review sections Start now, Today/Day by day, Deadlines, Events and Repeating have a per-device
  "Hide done" toggle (localStorage). Repeating rows count as done when every date in the period is.

### 3.4 Hats

Every item has one **hat** (category): Work, School, Home, Pets, Health, Personal.
Hats are editable per household (name, color, default visibility). Filtering by hat works
in every view. (Phase 1: Settings → Hats edits name/color/default visibility, adds hats, and
deletes a hat only when no item uses it, including items the editor can't see. Changing a
hat's default doesn't change existing items.)

*Added 2026-11-19:*
- **Look:** colors are picked from 10 base swatches (Slate, Red, Orange, Amber, Green, Teal,
  Cyan, Blue, Violet, Pink; `src/lib/hats/appearance.ts`) plus a "custom" swatch. A hat can
  also have an emoji **icon** from a curated grid (e.g. 🐶 for Pets), shown instead of the
  color dot or on a tinted circle of the hat color (`show_color`). Icons prefix calendar
  event titles, the hat dropdown and push notifications.
- **Info only:** a hat can be marked *info only* (e.g. a Holidays hat): its items' main
  occurrences show "Info only" instead of "Mark done", never appear in *Needs attention*, and
  don't count toward heavy weeks. Unlike default visibility, this applies to existing items
  too. Each item can override it (`items.info_only`: null = follow the hat, true/false =
  override). Prep steps of info-only items (e.g. "Order turkey") still need a check-off.

### 3.5 Visibility & sharing

- Every item is `private` (owner only) or `shared` (all household members).
- Default visibility comes from the hat: **Home, Pets → shared; Work, School, Health,
  Personal → private.** User can override per item.
- Shared items can be **assigned** to a household member.

### 3.6 Done log

Every completion (main occurrence or prep step) is recorded with who and when, plus an
optional note. The done log is browsable and feeds the "what you got done" newsletter sections.

---

## 4. Data model (Postgres / Supabase)

All tables have `id uuid pk default gen_random_uuid()`, `created_at timestamptz default now()`,
and **RLS enabled**. Times are `timestamptz`; all-day dates are `date`.

```sql
-- Household & membership
households      (id, name, timezone text default 'America/Chicago')
profiles        (id = auth.users.id, display_name, email, household_id fk,
                 theme text default 'system' check in ('system','light','dark'),   -- 2026-11-19
                 default_item_type text null, default_hat_id fk hats null on delete set null)
                 -- 2026-11-28: Settings → New items pre-selects type/hat; null = Event / first hat.
                 -- A type/hat in the /items/new link (e.g. "New goal") still wins.
household_invites (id, household_id, email, token, expires_at, accepted_at)

-- Categories
hats            (id, household_id, name, color, default_visibility text check in ('private','shared'),
                 sort_order int,
                 icon text null, show_color bool default true, info_only bool default false)  -- 2026-11-19

-- Items
items           (id, household_id, owner_id fk profiles, assigned_to fk profiles null,
                 type text check in ('event','recurring','deadline','goal','backlog'),
                 title text not null,
                 notes text,                         -- free-form: agent phone #, med brand, etc.
                 hat_id fk hats,
                 visibility text check in ('private','shared'),
                 start_date date null,               -- all-day date or start of multi-day event
                 end_date date null,                 -- multi-day events (trips)
                 start_time time null,               -- null = all-day
                 end_time time null,
                 rrule text null,                    -- RFC 5545, e.g. 'FREQ=MONTHLY;BYMONTHDAY=1'
                 rrule_until date null,
                 priority int null,                  -- backlog ordering
                 status text default 'active' check in ('active','archived'),
                 source text check in ('manual','capture','template','syllabus'),
                 template_key text null)

prep_steps      (id, item_id fk items on delete cascade, title, offset_days int check (offset_days >= 0), sort_order int)  -- >= 0 since 2026-11-28

-- One-off changes to a single occurrence of a recurring item
occurrence_overrides (id, item_id, occurrence_date date,
                 action text check in ('skip','move'), new_date date null, new_time time null)

-- Done log
completions     (id, item_id, prep_step_id null, occurrence_date date null,  -- null for backlog
                 completed_by fk profiles, completed_at timestamptz, note text)
                 unique (item_id, prep_step_id, occurrence_date)

-- Goals
goals           (item_id pk fk items, target_value numeric, unit text, direction text
                 check in ('decrease','increase','maintain'), period text default 'monthly',
                 baseline_value numeric, year int)
goal_checkins   (id, item_id, period_start date, value numeric, note text,
                 created_by fk profiles) unique (item_id, period_start)

-- Newsletters
newsletters     (id, user_id fk profiles, kind text check in ('daily','weekly','monthly','yearly'),
                 period_start date, period_end date,
                 data jsonb,                         -- deterministic sections (source of truth)
                 summary text null,                  -- AI prose; null if AI off/failed
                 rendered_html text, sent_email_at timestamptz null, read_at timestamptz null)
                 unique (user_id, kind, period_start)

newsletter_prefs (user_id pk, daily_in_app bool default true, weekly_in_app bool default true,
                 monthly_in_app bool default true, yearly_in_app bool default true,
                 daily_email bool default false, weekly_email bool default true,
                 monthly_email bool default true, yearly_email bool default true,
                 ai_summary_daily bool default false, ai_summary_other bool default true)

-- Web push (2026-11-19): one row per user per browser/device; owner-only RLS, no client UPDATE
push_subscriptions (id, user_id fk profiles, endpoint text unique per user (https only),
                 p256dh text, auth text, user_agent text, last_daily_on date)

-- AI cost tracking
ai_usage        (id, user_id, feature text, model text, input_tokens int, output_tokens int,
                 cost_usd numeric(10,6), created_at)
```

### Schema decisions (Nov 2026, Phase 1)

- `completions` uses `UNIQUE NULLS NOT DISTINCT (item_id, prep_step_id, occurrence_date)` —
  a plain unique constraint lets duplicates through because Postgres treats NULLs as distinct.
- `occurrence_overrides` has `unique (item_id, occurrence_date)`.
- `occurrence_date` on overrides and completions is always the **original** (un-moved)
  occurrence date — it is the stable key for an occurrence. A moved occurrence's prep steps
  are dated from its **new** date.
- Prep steps on multi-day events count back from `start_date`.
- Additions to the sketch above (migration `supabase/migrations/*_init_schema.sql`):
  `items.updated_at`; `household_invites.invited_by`; `profiles.household_id` is NOT NULL;
  `goals.period` ∈ weekly/monthly/quarterly/yearly; hat `color` is `#rrggbb`.
- Integrity: composite FKs keep an item's owner, assignee and hat inside the item's
  household, and a completion's prep step on the same item. Deleting an assignee's profile
  clears `assigned_to` only (`ON DELETE SET NULL (assigned_to)`, migration 2026-11-10). CHECKs enforce per-type shape
  (dated types need `start_date`; goal/backlog have none; only recurring (required) and
  deadline (optional) carry an RRULE; deadlines have no time; end ≥ start).
- `items.visibility` defaults from the hat when omitted (trigger). `owner_id`/`household_id`
  are immutable; only the owner may change visibility.
- Signup trigger on `auth.users` creates household + profile + the six hats + newsletter
  prefs. Phase 4 invites will need to join an existing household instead.
- RLS helpers live in the unexposed `app_private` schema (`current_household_id()`,
  `can_access_item()`). Users can update only their own `profiles.display_name`.
  `newsletters` and `ai_usage` rows are written only by the server (service role).

### RLS rules (summary)

- `items`: readable if `owner_id = auth.uid()` OR (`visibility = 'shared'` AND user is in the
  item's household). Writable by owner; shared items also **editable** by household members,
  but only the **owner can delete** an item.
- `prep_steps`, `occurrence_overrides`, `completions`, `goals`, `goal_checkins`: follow the
  parent item's access.
- `newsletters`, `newsletter_prefs`, `ai_usage`: owner only.
- `hats`, `households`: household members.
- The cron job uses the Supabase **service role key** server-side only.

---

## 5. Features

### F1. Calendar (built-in)

- Month, week, and day views; agenda list on mobile.
- Shows computed occurrences of all visible items + prep-step occurrences (visually distinct,
  e.g. lighter style with "prep" label and link to the parent item).
- Filter by hat, by person (mine / hers / shared), and by type.
- Click a date to create an item prefilled with that date.
- Check off occurrences directly from the calendar.
- Multi-day events (trips) render as spans.

**Done when:** a monthly recurring item, a deadline with two prep steps, a timed event, and a
3-day trip all render correctly across a DST change.

**Implementation notes (Phase 1, step 6):**
- `GET /api/calendar?start&end` (inclusive, ≤ 100 days) expands visible items server-side
  (RLS-scoped) into entries via `src/lib/calendar/entries.ts` (pure, tested).
- Times are sent as household wall-clock strings with no offset and FullCalendar runs with
  `timeZone="UTC"`, so 2 PM shows as 2 PM in any browser timezone. "Now"/"today" are computed
  in the household timezone. Times are *not* converted to a traveler's local time.
- Person filter: "Mine" = owned by or assigned to me; "<name>'s" = owned by or assigned to
  them; "Shared only" = visibility shared. Filters, view and date live in the URL.
- Phones default to the Agenda (list) view. Clicking a day or time slot opens a new item
  prefilled with that date (and a one-hour time for slots).
- Middleware returns 401 JSON (not a login redirect) for signed-out `/api/*` requests. The
  Phase 2 cron route must be exempted and authenticate with `CRON_SECRET` instead.

### F2. Items & item editor

- Create/edit/archive all five types with type-specific fields.
- Notes field on every item (multi-line, plain text with clickable links/phone numbers).
- Prep steps editor: add/remove steps with "N days/weeks before".
- Recurrence editor with common presets (weekly, monthly on day N, every N months, yearly)
  plus "custom" (stored as RRULE).
- Edit-this-occurrence vs edit-the-series for recurring items (skip / move one occurrence).

**Implementation notes (Phase 1, step 5):**
- Editor input is validated by `parseItemInput` (`src/lib/items/input.ts`), shared by client
  and server; it normalizes per type (e.g. deadlines drop times, backlog/goal drop dates and
  prep steps) and mirrors the DB CHECKs. Single-day end time must be after start time.
- Recurrence presets: daily, weekly (days), monthly on day N (or last day), monthly on the
  Nth weekday (1st–4th/last), yearly on a date, yearly on the Nth weekday of a month
  (`FREQ=YEARLY;BYMONTH=11;BYDAY=4TH` — Thanksgiving, Memorial Day; added 2026-11-19), plus custom RRULE. Stored rules that don't exactly match
  a preset are shown and kept as custom. Repeat end uses `rrule_until`, not UNTIL.
- Saving syncs prep steps by id (kept steps keep their completions; removed steps delete
  theirs). A failed prep-step save on create rolls back the new item.
- A non-owner editing a shared item can't change visibility (UI locked + server ignores it +
  DB trigger). Only the owner sees Delete.
- "Schedule" on a backlog item opens the editor as an event or deadline.

**Implementation notes (Phase 1, step 7: this date vs. the series):**
- Skip/move apply only to items with an RRULE; one-off items are just edited. Server actions
  (`items/occurrenceActions.ts`) verify the date is a real occurrence (`isOccurrenceOf`) and
  upsert one override per `(item_id, occurrence_date)`.
- Move rules (`planMove`, tested): all-day items stay all-day; timed items keep their time and
  duration unless a new time is given; moving back to the original date+time deletes the
  override. Only changed parts are stored.
- Calendar: clicking an entry opens a panel (skip / move / undo move / edit series / open
  item) with an Undo banner afterwards. Item page: per-date skip/move and a "Skipped dates"
  list with Restore. Prep steps follow a moved date.
- Editing the series doesn't delete overrides; overrides for dates no longer in the
  schedule are ignored by the engine.

### F3. Done log

- Checking off writes a `completions` row; undo deletes it.
- Done log page: reverse-chronological, filter by hat/person/month, with counts per month.

**Implementation notes (Phase 1, step 8):**
- Check off from the calendar panel (with an optional note), the item page (upcoming dates,
  their prep steps, and a "Last 30 days" list for catching up), and backlog items (once,
  no date). Goals don't check off; they use check-ins (F4).
- Server actions validate the target (`completionTargetError`, tested): the date must be a
  real, un-skipped occurrence; backlog has no date; prep steps must belong to the item (FK).
  Marking done twice is a no-op. Done occurrences hide skip/move until undone.
- Calendar entries carry `done`/`doneBy` (strikethrough + ✓; "Done" filter toggle). The
  partner sees who checked it off.
- Done log groups by household-local day/month (`src/lib/done/doneLog.ts`, DST-aware month
  bounds), shows the last 12 months' counts, and supports undo.

### F4. Goals

- Goal item with target, unit, direction, period (monthly default).
- Monthly check-in prompt (appears in the monthly newsletter and on the dashboard).
- Simple progress chart: values per period vs target line.

**Decision (Nov 2026): check-ins record a reading.** Each check-in is the measurement for
that period (weight, savings balance…), not the amount achieved. Progress is computed
(`src/lib/goals/goals.ts`, tested):
- `decrease`/`increase`: a period is on target if the reading moved by ≥ `target_value` ×
  periods since the previous reading (a missed month doubles the expected change).
- `maintain`: on target if the reading is within ± `target_value` of the baseline.
- `baseline_value` is optional; without it, the first reading is the starting point and isn't
  evaluated. `year` is optional (for the yearly review).
- Periods: weekly (weeks start Sunday), monthly, quarterly, yearly. A check-in's
  `period_start` must be a period start and not in the future; one per period (update
  replaces). Changing a goal item to another type deletes its goal row and check-ins.
- UI: goal fields in the item editor; Goals page and goal item page show start/latest/change/
  on-target, a check-in form (current or recent periods), an inline-SVG chart (dashed target
  path, or a band for maintain), and history with delete. The calendar shows a banner when a
  goal's current period has no check-in.

### F5. Fast capture

- One text box available everywhere (header on desktop, floating button on mobile).
- `POST /api/capture { text }` → server calls Claude with: today's date, household timezone,
  the hat list, and a strict JSON schema (tool use / structured output) for an `ItemDraft`:
  type, title, hat, dates/times, rrule, suggested prep steps, notes, visibility.
- UI shows an **editable, prefilled card**; user taps **Confirm** to save. Never auto-save.
- **Fallback:** if AI is disabled, over budget, or errors, parse with `chrono-node` for the
  date/time and keyword-match the hat (e.g. vet/flea/dog/cat → Pets); title = raw text.
- Examples that must work:
  - "vet appt for the cat Dec 3 at 10" → event, Pets, Dec 3 10:00
  - "flea and tick meds for dog and cat on the 1st every month" → recurring, Pets, BYMONTHDAY=1
  - "home insurance renews Oct 15, remind me to shop quotes 6 weeks before" → deadline,
    Home, yearly, prep step 42 days

### F6. Starter templates

- Template packs stored as static TypeScript data in `src/lib/templates/`.
- Packs: **Pets** (monthly flea/tick, monthly heartworm, annual vet exam, vaccines),
  **Home** (HVAC filter every 3 months, smoke detector test monthly / batteries yearly,
  gutters in fall, water heater flush yearly, insurance renewal yearly with prep steps),
  **Seasonal** (Halloween, Thanksgiving, holiday gifts, taxes — each with prep steps).
- Picker UI: choose items, adjust dates/assignee, then bulk add. Source = `template`.

### F7. Syllabus import

- Paste text or upload a PDF.
- `POST /api/syllabus` → Claude (`claude-sonnet-5-5`) extracts a list of drafts: course,
  title, type (deadline vs event), date, time, and default prep steps
  (exams: "start studying" 7 days before; projects: "start" 14 days before).
- Review table: edit/uncheck rows, then bulk add under the School hat. Source = `syllabus`.

### F8. Newsletters

See §6.

### F9. Sharing (Phase 2) ✅ invites done

- Invite by email → magic link → joins household.
- Per-item visibility toggle; hat-level default visibility setting.
- Assignment: "assigned to" shown on cards and in newsletters ("Hers: …").

**Implementation notes (Phase 2, step 4, 2026-11-17):**
- Settings → Household → *Invite someone* (name + email). The server inserts a
  `household_invites` row through RLS (my household, `invited_by` = me), then calls the Auth
  admin API `inviteUserByEmail` (service role, `src/lib/supabase/admin.ts`, guarded by
  `server-only`). That creates the account immediately; the signup trigger sees the pending
  invite and puts the profile in the inviter's household (no new household/hats) and marks
  the invite accepted. One pending invite per email (partial unique index).
- Invite email template: `supabase/templates/invite.html` (button → `/auth/confirm?type=invite`).
  Supabase links expire after an hour, so the email explains signing in later with a code;
  invitees can always sign in from the login page because their account exists.
- "Joined" is tracked by the app (`app_metadata.joined_at`, set on the first real sign-in via
  `/auth/confirm`, `/auth/callback` or the code form). Supabase sets `last_sign_in_at` when a
  sign-in email is merely *sent* to an invited user, so it can't be trusted for this.
- Pending members show *Resend sign-in email* (code + button) and *Cancel invite* (deletes the
  unused account + invite). Invites are for **new** accounts only; joining an existing account
  (and removing an active member) is deferred.
- `ALLOWED_EMAILS` now means "who may *create* an account from the sign-in page"
  (`shouldCreateUser`); anyone with an account can sign in. Hosted sign-ups stay disabled.
- Items list shows "for <name>" when an item is assigned.

### F10. PWA (Phase 2: install basics · Phase 3: offline + push)

- **Phase 2:** web app manifest, icons (incl. `apple-touch-icon`), standalone display,
  theme color, iPhone safe-area handling, phone-friendly navigation, and an "Add to Home
  Screen" instructions page.
- *Implemented 2026-11-17:* `app/manifest.ts` (start `/calendar`, standalone), icons generated
  with `next/og` (`/icon/32|192|512`, `/apple-icon`; public in middleware), `appleWebApp`
  metadata, `viewport-fit=cover` with safe-area padding, phone bottom tab bar + header "+"
  (desktop keeps the top nav), calendar filters fold behind a button on phones, public
  `/install` guide. **Sign in with a code:** a home-screen app has its own cookie jar, so the
  email also carries `{{ .Token }}` and the login screen accepts it (`verifyOtp` type
  `email`); the button link still works for browsers.
- **Phase 3:** service worker; offline read-only cached view of the current week; web push
  notifications (iOS requires the app to be installed to the home screen first, iOS 16.4+).
- *Push implemented 2026-11-19:* `public/sw.js` (push + notification click → opens the app;
  no caching yet), Settings → Notifications per device (turn on/off, send a test; explains the
  iPhone home-screen requirement and blocked permissions), VAPID via the `web-push` package.
  One morning summary per day from the daily cron (§8); timed reminders would need a more
  frequent scheduler than Vercel Hobby allows.

### F11. Review views (Phase 2) ✅

Decision 2026-11-16: the deterministic newsletter content ships first as an **in-app Review
page** you open on your own schedule (Sunday for the week, the 1st for the month, …). No
AI, no stored editions, no email needed. Built on the same pure builder as §6 so emailed
editions (Phase 3) and AI summaries (Phase 5) reuse it unchanged.

- **Periods** (with prev/next arrows): **Today · Week (Sun–Sat) · Month · Quarter
  (Jan/Apr/Jul/Oct) · Year** (calendar-aligned), plus rolling **Next 30 / 60 / 90 days**
  from today.
- **Sections** (empty sections hidden):
  - **Needs attention:** overdue occurrences and prep steps, not done.
  - **Start now:** prep steps whose date falls in the period.
  - **Deadlines** and **Events**: by day for Today/Week, by week for longer periods.
  - **Recurring:** by day for short periods; **collapsed** for Month and longer
    ("Flea meds · monthly · 3×").
  - **Heavy weeks** (§6.3) for Month and longer.
  - **Goals:** check-ins due and progress.
  - **Looking back:** what got done in the previous period of the same length.
- Quarter and Year views emphasize deadlines, events, trips and prep starts, and summarize
  repeating items instead of listing every one.
- Check-off works directly from the review. Respects visibility (per user) and the same
  hat/person filters as the calendar.

**Implemented 2026-11-17** (`src/lib/review/periods.ts`, `build.ts`, page `/review`, tested):
- The page opens on the period that fits the day: Jan 1 → Year, quarter start → Quarter,
  1st → Month, Sunday → Week, else Today. ← / → for aligned periods; rolling periods have
  none.
- Reuses the calendar loader, so skips, moves, privacy and done state match the calendar.
- **Needs attention** appears only when the period includes today (not on past or future
  periods). Repeating items collapse to their latest miss ("+N earlier missed").
- **Short periods** (Today, Week): *Start now* (prep) + *Day by day* (every main occurrence).
  **Long periods** (> 14 days): *Start now* and *Deadlines* / *Events* grouped by week (prep
  for repeating items left out), *Repeating* summarized (count, done, next date),
  *Heavy weeks* (≥ 8 things, ≥ 3 deadlines, or a multi-day event overlapping ≥ 2 other
  events/deadlines).
- *Looking back* covers completions in the previous equal period (count, by hat, latest 8).
  *Goal check-ins due* shows on current periods.
- Show: Everyone / Mine / <partner>'s / Shared (same rules as the calendar).
- "Review" is the first tab and the **home page** (decided 2026-11-17): sign-in, `/`, the logo
  and the home-screen icon (`start_url`) all open Review.

### F12. Appearance (2026-11-19)

- **Theme:** Settings → Account → Theme: Match device / Light / Dark, saved per account
  (`profiles.theme`). The app layout sets `data-theme` on its wrapper; `globals.css` remaps
  Tailwind's palette variables in dark mode (neutral scale inverted, accents mirrored and
  softened), so components keep using normal utility classes. Hat colors stay as chosen.
  Pages outside the app (login, install) follow the device.
- **Header:** on tablets/desktops Settings is a gear icon with a "Settings" tooltip between the
  display name and Sign out (no longer in the top nav). Phones keep the Settings tab.

---

## 6. Newsletter engine

> Sequencing (decided 2026-11-16): the pure builder ships in **Phase 2** as the in-app Review
> page (F11). The daily cron, stored editions and email delivery come in **Phase 3**, and AI
> summaries in **Phase 5**. The architecture below is unchanged.

### 6.1 Architecture

```
buildNewsletterData(userId, kind, periodStart)  → NewsletterData (pure, deterministic, tested)
summarize(NewsletterData)                        → string | null  (optional AI)
render(NewsletterData, summary)                  → HTML (in-app + email)
```

- `NewsletterData` is the source of truth and is always complete. AI summary is a bonus
  paragraph at the top. If AI fails, the edition still ships without it.
- Editions are per **user** (private items differ between people).
- Stored in `newsletters`; idempotent via `unique (user_id, kind, period_start)`.

### 6.2 Editions & sections

| Edition | When | Sections |
|---|---|---|
| Daily | every morning | Today's events (with times) · Due today · Prep steps due today · Overdue (last 7 days, not done) |
| Weekly | Sunday | The week ahead by day · Deadlines this week · Prep to start this week · Recurring this week · Done last week (count + list) |
| Monthly | 1st of month | Key dates · Deadlines · **Start now** (prep steps falling this month) · Recurring this month · Goals: last month's check-in + progress · **Heavy weeks** flags · Coming next month preview · This month last year · Done last month |
| Yearly | Jan 1 | Goals overview + year-end results · Big dates for the year (renewals, trips, semester dates) · Year in review: completions by hat and month |

### 6.3 "Heavy period" detection (deterministic)

Flag a week as heavy when **any** of: ≥ N dated occurrences (default 8), any multi-day event
overlapping ≥ 2 other deadlines/events, or ≥ 3 deadlines. The flag text names the
reasons ("2 trips + finals"). AI may rephrase it but never invents it.

### 6.4 Delivery

- In-app: newsletters page (archive, unread badge). Always on.
- Email: per-edition toggles in `newsletter_prefs` (defaults: daily off, others on).
- Email requires a verified sending domain in Resend for recipients beyond the account owner.

---

## 7. AI usage & cost controls

| Feature | Model | Approx. tokens/call | Approx. cost/call |
|---|---|---|---|
| Fast capture | `claude-haiku-5-5` | ~1.5K in / 300 out | ~$0.0003 |
| Daily summary (optional) | `claude-haiku-5-5` | ~3K in / 500 out | ~$0.0006 |
| Weekly / monthly / yearly summary | `claude-haiku-5-5` (configurable) | ~5–15K in / 1–2K out | ~$0.001–0.003 |
| Syllabus extraction | `claude-sonnet-5-5` | ~10K in / 3K out | ~$0.05 |

Prices used: Haiku 5.5 $0.10 / $0.50 per M tokens (prompts ≤100K); Sonnet 5.5 $2 / $10.
Re-check before launch. Expected total for two users: well under $1/month.

Controls:
- `AI_ENABLED` env flag (global kill switch) + per-feature toggles.
- `AI_MONTHLY_BUDGET_USD` (default 2.00): log every call to `ai_usage`; when the month's total
  reaches the budget, features fall back to non-AI behavior and show a small notice.
- Daily summaries are **off by default** (deterministic daily edition is enough).
- Keep prompts small: send only the structured section data, never the full item table.
- Never send more than needed: no notes field content in newsletter prompts unless relevant.

---

## 8. Scheduling

- **One** Vercel cron (Hobby plan allows once per day, UTC, fires anywhere within the hour):
  `vercel.json` → `"0 11 * * *"` → `GET /api/cron/daily`
  (11:00 UTC = 5am CST / 6am CDT; may land up to ~59 min later).
- Protect the route with `Authorization: Bearer ${CRON_SECRET}`.
- The job, per user: compute the local date in the household timezone; always build the daily
  edition; also weekly if local Sunday; monthly if local 1st; yearly if Jan 1. Skip editions
  that already exist (idempotent). Send emails per prefs.
- *Implemented 2026-11-19 (push only):* `vercel.json` + `src/app/api/cron/daily/route.ts`. For
  each push subscription not yet sent today (household-local `last_daily_on`), it loads that
  user's entries with the service role, scoped like `items_select` (own + household shared),
  builds the morning push (`src/lib/push/daily.ts`: today's not-done items and prep steps,
  skipping items assigned to someone else, plus an overdue count; nothing on empty days), and
  deletes subscriptions the push service reports gone (404/410). Failed sends retry next run.
  Newsletter editions and email digests will be added to the same job.
- Side benefit: the daily DB activity keeps the Supabase free project from auto-pausing
  (free projects pause after ~7 days of low activity).
- Design so the scheduler can be swapped (e.g. GitHub Actions or Supabase pg_cron) without
  changing the job code.

---

## 9. Security & privacy

- Auth required on every page and API route. RLS on every table (deny by default).
- Auth: magic link via `signInWithOtp`. Since 2026-11-17 the email template links to
  `/auth/confirm?next=…&token_hash=…&type=email`, which calls `verifyOtp`, so a link
  requested on one device can be opened on another (e.g. laptop → iPhone Mail). The
  template is `supabase/templates/magic_link.html` (used locally via `config.toml`; paste the
  same into the hosted project's Magic Link template). `/auth/callback` (PKCE code) remains
  for compatibility. Middleware refreshes the session and redirects signed-out requests to
  `/login?next=…` (`next` is sanitized to in-app paths only).
- Sign-ups: `ALLOWED_EMAILS` blocks other emails in the login action, but the anon key can
  still call Supabase Auth directly — so after both accounts exist, **disable new sign-ups in
  the hosted Supabase project**.
- Anthropic, Resend, and Supabase service keys are **server-only** env vars; never
  `NEXT_PUBLIC_*`.
- Don't store full account, policy, or card numbers in notes; show a gentle hint in the notes
  field placeholder. Contact names/phone numbers are fine.
- Supabase free plan has no automatic backups → provide a **JSON export** (Settings → Export)
  and run it monthly; consider a scheduled export later.
  Implemented in Phase 1: `GET /api/export` returns everything the signed-in user can see
  (read through RLS, paged): households, profiles, hats, items, prep_steps,
  occurrence_overrides, completions, goals, goal_checkins, and their own newsletter_prefs,
  with `version`, `exportedAt` and per-table `counts`. Each person's export differs (private
  items). There is no import yet.
- Strip notes from AI prompts by default (see §7).

---

## 10. Build phases

### Phase 1 — Foundation (no AI) ✅ complete 2026-11-10
- Next.js + Supabase setup, magic-link auth, household auto-created on first login.
- Schema + RLS + seed hats. Sharing columns exist from day one.
- Item CRUD for all five types, notes, prep steps, recurrence (RRULE), occurrence overrides.
- Calendar month/week/day + agenda; hat/type filters.
- Check-off + done log page.
- Goals + check-ins (basic).
- JSON export (Settings → Export) — pulled forward from §9 since the free plan has no backups.
- Tests: recurrence expansion, prep-step date math, DST boundaries, RLS policies.

**Done when:** you can run your real life in it for a week without AI.

**Verification (2026-11-10):** 149 unit tests (recurrence, prep math, DST 2026/2027,
overrides, done log, goals, filters), 55 RLS/policy tests, and 108 headless-browser checks
across calendar, skip/move, check-off/done log, goals, settings/export (two users, desktop +
phone + a non-Chicago browser timezone). The remaining "done when" is real-world: use it
for a week on the hosted deployment.

> Re-planned 2026-11-16 around the real goals: use it on iPhone, together with my fiancée,
> with regular reviews. AI is optional and comes last.

### Phase 2 — Go live, together, on iPhone
- **Deploy:** hosted Supabase project (free) linked with migrations pushed; Vercel (Hobby)
  project; production env vars; Supabase Auth Site URL and redirect URLs for the Vercel domain.
- **Auth email:** Supabase's built-in sender only reaches project team members and is
  heavily rate-limited, so magic links and invites go through **Resend SMTP with a verified
  sending domain** (about $10–15/yr, approved).
- **Lock down sign-ups** once the owner account exists; new people join only by invite.
- **Invites (F9):** invite by email from Settings → Household; the link signs the invitee in
  and joins them to the household. Show "assigned to" on items and in reviews.
- **Home-screen install (F10, Phase 2 part):** manifest, icons, standalone mode, safe areas,
  phone navigation, install guide.
- **Review views (F11)** with heavy-week detection (§6.3).
- Tests: review builder for every period (incl. DST and quarter/year edges), heavy weeks,
  invite acceptance + RLS for invites.

**Done when:** both of us use it from the iPhone home screen for a week, including a Sunday
weekly review.

**Status (2026-11-17): built and live.** Deployed at https://mindclear.app (Cloudflare DNS →
Vercel; hosted Supabase; Resend SMTP from `login@mindclear.app`; sign-ups disabled).
Verification: 175 unit tests, 63 RLS/policy tests, 156 headless-browser checks (calendar,
skip/move, done, goals, settings/export, invites, review, iPhone layout + code sign-in).
Final-pass fixes: exact email matching in invites (`ilike` treated `_` as a wildcard), and
baseline security headers (`X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`,
`Referrer-Policy`, `Permissions-Policy`, no `X-Powered-By`). Remaining: the real-world week.

### Phase 3 — Phone & reminders
- Service worker: offline read-only view of the current week.
- Web push: reminders on prep-step dates, due items, and goal check-ins.
- Read-only `.ics` subscription feed (items appear in Apple/Google Calendar).
- Daily cron (`vercel.json`, §8), stored editions in `newsletters`, and **email digests** via
  Resend (weekly Sunday, monthly 1st, etc.) with a preferences page.

### Phase 4 — Time-savers
- Template packs + picker (F6).
- Quick-add with natural dates using `chrono-node` and keyword hat matching (the non-AI
  path of F5) with a confirm card.
- Syllabus import, manual first (paste a table).
- "This month last year" section and heavy-week refinements.

### Phase 5 — AI (optional)
- AI review/newsletter summary paragraph, `ai_usage` logging, budget guard (§7).
- AI fast capture (F5) on top of the Phase 4 quick-add.
- AI syllabus extraction from text and PDF (F7).

### Later / maybe
- Google Calendar two-way sync.
- TimeTree data import (if an export path exists).
- Native iOS app.

---

## 11. Free-tier constraints to respect

| Service | Free limit that matters | How we handle it |
|---|---|---|
| Vercel Hobby | Cron once/day, UTC, ±59 min | Single daily job decides all editions |
| Supabase Free | Pauses after ~7 days low activity; no backups | Daily cron keeps it active; JSON export |
| Resend Free | 3,000 emails/mo, 100/day | Two users ≈ <100/mo |
| Claude API | Paid per token (separate from Claude.ai subscription) | Haiku default, budget cap, AI-off fallback |

---

## 12. Environment variables

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # server only
ANTHROPIC_API_KEY=                # server only
RESEND_API_KEY=                   # server only
EMAIL_FROM=                       # e.g. "Mental Load <newsletter@yourdomain.com>"
CRON_SECRET=
AI_ENABLED=true
AI_MONTHLY_BUDGET_USD=2.00
APP_TIMEZONE=America/Chicago
ALLOWED_EMAILS=                   # optional sign-in allowlist (comma-separated)
NEXT_PUBLIC_VAPID_PUBLIC_KEY=     # web push; public by design. Generate: npx web-push generate-vapid-keys
VAPID_PRIVATE_KEY=                # server only
VAPID_SUBJECT=                    # contact for push services, e.g. https://mindclear.app
```

---

## 13. Open questions

- App name: **MindClear** (decided 2026-11-17; repo, package and database keep `mental-load`).
- Sending domain for email: **decided 2026-11-16, buy one (~$10–15/yr)**. Needed in Phase 2
  for magic-link/invite emails (Resend SMTP), and later for digests. Domain: **mindclear.app** (Cloudflare).
- Whether daily email should exist at all, or daily stays in-app only.
- Goal check-in reminder: newsletter only, or also a push notification?
