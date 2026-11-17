# MindClear: Phase 1 walkthrough

MindClear (the app's name; the repo is still `mental-load`). A hands-on tour of everything that works today. It runs **locally on your computer**: nothing
is online yet, no real emails are sent, and there's no AI. Plan on 30–45 minutes.

Keep a scratch list of anything confusing, slow, ugly or missing while you go. That list is
the most useful input before we deploy.

---

## 0. Start the app

In the VS Code terminal (WSL):

1. Make sure **Docker Desktop** is running on Windows.
2. Start the local database: `npm run db:start` (about 10–30 seconds; it's fine if it's already running).
3. Start the app: `npm run dev`
4. Open **http://localhost:3000**

When you're done for the day: stop the app with **Ctrl+C**. You can leave the database
running or stop it with `npm run db:stop`. Your data survives either way.

> Only one `npm run dev` at a time. Two copies in this folder corrupt each other (that's
> what caused the error back in step 7).

---

## iPhone (live site)

1. In **Safari**, open **https://mindclear.app**, then tap **Share → Add to Home Screen**. Leave
   **Open as Web App** on (if shown), then tap **Add** (full guide at mindclear.app/install).
2. Open MindClear from the home screen, enter your email, and **type the code** from the email.
   Tapping the email's button would sign in Safari, not the home-screen app.
3. On phones, use the bottom tabs. **+** (top right) adds an item. Calendar filters live behind
   **Filters**. Sign out is at the bottom of **Settings**.

## 1. Sign in

1. On the sign-in page, enter any email and click **Email me a sign-in code**.
2. Open the local inbox at **http://127.0.0.1:54324** (Mailpit), open the newest email to
   that address, and click its sign-in link.
3. Either type the **code** from the email, or tap its button (the button works on any device).
   Each code/link works once and expires after an hour.

The first sign-in for an email creates your **household**, your **profile**, and six
**hats**: Work, School, Home, Pets, Health, Personal. Home and Pets are *shared* by default;
the rest are *private*.

---

## 2. Settings: set yourself up

Click **Settings** in the top bar.

- **Display name:** change it and click **Save**. It appears in the header and on things you
  check off.
- **Hats:**
  - Change a color, rename one, or switch **Private by default / Shared by default**, then **Save**.
  - **+ Add hat** to create one, e.g. "Wedding".
  - **Delete** only works when no item uses that hat.
- **Export** is covered in section 9.

---

## 3. Create items (the five types)

Click **Items → New item** (or **New item** on the calendar). Pick a type at the top; the form
shows only the fields that type needs. Watch the **Next dates** preview update as you type.

Try these real examples:

| Try this | Type | What to fill in |
|---|---|---|
| Dentist, Thursday at 2 PM | Event | Date, uncheck **All day**, 2:00 PM to 3:00 PM, hat Health |
| Weekend trip | Event | Check **Spans multiple days**, pick first and last day |
| Flea & tick meds on the 1st | Recurring | Start date, **Repeats → Monthly on a date → 1**, hat Pets |
| HVAC filter every 3 months | Recurring | **Monthly on a date**, change "Every 1" to **3** |
| Team standup Mon/Wed/Fri 9 AM | Recurring | **Weekly**, tap Mon, Wed, Fri, times 9:00–9:15, hat Work |
| Home insurance renewal | Deadline | Due date, **Repeats → Yearly** |
| Fix the fence | Backlog | Just a title and maybe a priority (lower = sooner) |
| Lose 4 lbs a month | Goal | See section 8 |

### Prep steps (lead time)
On any dated item, click **+ Add prep step**. For example, on the insurance renewal:
- "Shop quotes", **6 weeks before**
- "Decide & renew", **2 weeks before**

Each step shows the real date it lands on. Prep steps appear on the calendar and get checked
off separately.

### Notes
Type contacts, phone numbers and links, e.g. `Agent: Sam (312) 555-0142 https://example.com`.
On the item page they become clickable. Please don't store full account, policy or card
numbers.

### Visibility
New items follow their hat's default (Home and Pets → shared). You can override it per item.
**Shared** items are visible to everyone in the household; **private** items are only yours.

---

## 4. The item page

Click any item to open it. You'll see:

- What it is and when, plus clickable notes.
- **Upcoming:** the next 5 dates, each with its prep steps and their dates.
- **Last 30 days:** recent dates you can still check off.
- Buttons:
  - **Edit**
  - **Archive** (hides it everywhere but keeps it; find it under Items → **Archived**, then **Restore**)
  - **Delete** (owner only, asks for confirmation)

**Backlog items** also have **Schedule as event** and **Schedule as deadline**, which turn a
someday task into a dated one.

---

## 5. Calendar

Click **Calendar** (it's also the home page).

- **Views:** **Month / Week / Day / Agenda**. On a phone-sized window it opens in Agenda.
- **Arrows** move through time; **Today** jumps back.
- **Colors** come from hats. **Dashed, italic** entries are prep steps; **"Due:"** marks deadlines.
- **Filters** (top row):
  - Click a hat or type to hide it.
  - **Prep steps** and **Done** hide those entries.
  - **Show** switches between Everyone, Mine, a person, or Shared only.
  - **Clear filters** resets everything.
  - Filters stay put when you refresh.
- **Click an empty day** to start a new item on that date. In Week or Day view, **click a time
  slot** to start a one-hour event at that time.
- **Times are always Chicago time**, even if your computer's clock is set elsewhere.

**Try it:** look at a week that crosses a daylight-saving change (e.g. Nov 1, 2026, or
Mar 14, 2027). Timed items should stay at the same clock time.

---

## 6. Change one date, not the whole series

Click an entry from a **repeating** item on the calendar. A panel opens:

- **Skip this date:** removes just that one. A dark banner offers **Undo**.
- **Move this date…:** pick a new date and/or time. Prep steps move with it, and timed items
  keep their length.
- **Undo move:** on a moved entry (it shows "(moved)").
- **Edit series:** changes every date (opens the editor).
- **Open item.**

The same **Skip / Move** buttons are on each upcoming date on the item page. Skipped dates are
listed there under **Skipped dates** with a **Restore** button.

One-off items don't have Skip or Move; just edit them.

---

## 7. Check things off and see the Done log

- **Calendar:** click an entry, then **✓ Mark done** (optionally **Add a note** first). It turns
  faded with a ✓ and strikethrough. **Undo** reverses it.
- **Item page:** each upcoming date and each prep step has its own **✓ Mark done**. Use **Last
  30 days** to catch up on missed ones.
- **Backlog:** the item page has a **Status** box with **✓ Mark done** (no date). Done backlog
  items drop to the bottom of the Items list with a ✓.
- **Done** page (top bar):
  - Everything checked off, newest first, grouped by day.
  - The bar chart shows the last 12 months; click a bar to view that month.
  - Filter by hat or person.
  - **Undo** on any row.

---

## 8. Goals

Click **Goals → New goal** (or New item → Goal).

Each check-in records a **reading**, such as your weight or your savings balance. The app
works out the change.

| Field | Example: lose weight | Example: save money |
|---|---|---|
| Direction | Go down | Go up |
| Check in | Monthly | Monthly |
| Target change per month | 4 | 500 |
| Unit | lbs | $ |
| Starting reading | 190 (optional) | leave blank (your first check-in becomes the start) |

Then on the **Goals** page:

1. Enter this month's reading and click **Check in**. Checking in again for the same month
   replaces the reading (the button says **Update**).
2. Use the **Period** dropdown to back-fill an earlier month.
3. Watch **Start / Latest / Change / On target**. The chart shows your readings against a dashed
   target line. Green dots are on target, amber dots are behind.
4. Open **Check-in history** to see how far short each month was, and to delete a reading.

A goal that's on target for one month but misses the next counts as "1 of 2". Skipping a month
doubles the expected change for the next reading.

**Stay steady** goals mean "stay within ± the target of the starting value" and show a shaded
band instead of a line.

When a goal has no reading for the current month, the **Calendar** shows a yellow
"needs a check-in" banner.

---

## 9. Export (your backup)

**Settings → Download JSON export** saves a file of everything you can see: items, prep steps,
skips and moves, the done log, goals and check-ins, and hats. Once the app is live, do this
about monthly, since the free database plan has no automatic backups. There's no import yet.

---

## Review (your weekly/monthly check-in)

Tap **Review**. It opens on the period that fits the day: **Week** on Sundays, **Month** on
the 1st, **Quarter** and **Year** at their starts, otherwise **Today**. Switch with the chips:
Today · Week · Month · Quarter · Year · Next 30/60/90 days. ← / → step through weeks, months,
etc.

- **Needs attention:** missed things from the last 30 days (repeating items show just the
  latest, with "+N earlier missed").
- **Start now:** prep steps in the period.
- **Day by day** (Today/Week), or **Deadlines / Events by week + Repeating summary + Heavy
  weeks** (longer periods).
- **Looking back:** what got done in the previous period.
- **✓ Mark done** works right there. **Show** switches between Everyone, Mine, your partner's,
  and Shared.

## 10. Invite your partner (live site)

1. **Settings → Household → Invite someone**: enter their name and email, then **Send invite**.
2. They get an email from MindClear. **Join and sign in** works for an hour. After that,
   they just go to mindclear.app and sign in with their email (they'll get a code).
3. Until they join, Settings shows *Invited · hasn't joined yet* with **Resend sign-in email**
   and **Cancel invite**.
4. Once joined, they see your **shared** items (Home and Pets by default), never your private
   ones. Shared items can be **assigned** to one of you; the Items list shows "for <name>".

## 11. Local only: try it as two people without invites

For quick local testing you can still put a second account into your household by hand:

1. Open a **private/incognito window** and sign in with a second email (e.g. `her@test.local`);
   the link arrives in Mailpit as before.
2. Right now she's in her own separate household. To put her in yours, open **Supabase Studio**
   at **http://127.0.0.1:54323**, go to **SQL Editor**, and run (with your emails):
   ```sql
   update profiles
   set household_id = (select household_id from profiles where email = 'YOUR-EMAIL')
   where email = 'her@test.local';
   ```
3. Refresh both windows. Check that:
   - She sees your **shared** items (Home, Pets) but not your **private** ones.
   - She can edit shared items but can't delete them or change who sees them.
   - When she checks something off, you see "Done by …".
   - Her private items stay hidden from you.

This is a local-only shortcut. On the real site, use **Invite someone** (section 10).

---

## What's *not* in Phase 1 (expected gaps)

- No newsletters (daily/weekly/monthly/yearly). That's Phase 2.
- No fast-capture text box or AI of any kind (Phase 2), and no syllabus import or template
  packs (Phase 3).
- No push notifications or offline mode yet (Phase 3).
- No real emails: sign-in links only appear in the local Mailpit inbox.
- Local only. It isn't online until we deploy.

## If something goes wrong

| Symptom | Fix |
|---|---|
| "That sign-in link didn't work" | Request a new one. Links are single-use and expire after an hour. |
| Pages error out / 500 after running things in two terminals | Stop the app (Ctrl+C), run `rm -rf .next`, then `npm run dev` again. |
| "Port 3000 is in use" | Another `npm run dev` is still running. Close that terminal. |
| Database errors / can't connect | Make sure Docker Desktop is running, then `npm run db:start`. |
| Want a clean slate | `npm run db:reset` **wipes all local data**, including your account. |

---

## Where we are (Nov 10, 2026)

- **Phase 1 code is complete and tested** (149 unit tests, 55 database-permission tests,
  108 browser checks).
- **Next, after you've played with it:**
  1. Create the hosted Supabase project and push the database.
  2. Deploy to Vercel.
  3. Sign in on the live site and turn off new sign-ups.
  4. Use it for real for a week (Phase 1's "done when").
- **Then Phase 2:** newsletters, the daily email, and AI fast capture.
