/**
 * The morning push notification: one message per person per day. Pure and tested.
 * Input entries come from the same loader as the calendar (visibility, skips/moves, done
 * state and info-only already applied).
 */
import type { CalendarEntry } from "@/lib/calendar/entries";
import { formatWallTime, type ISODate } from "@/lib/dates/isoDate";
import { buildReview, hasOpenWork } from "@/lib/review/build";
import { reviewRange } from "@/lib/review/periods";

export interface PushMessage {
  title: string;
  body: string;
  /** Where tapping the notification opens. */
  url: string;
  /** Replaces an earlier notification with the same tag instead of stacking. */
  tag: string;
}

const MAX_LISTED = 4;
const MAX_BODY = 240;

/** Someone else's assigned task isn't "mine to do"; everything else visible is. */
const forMe = (e: CalendarEntry, userId: string) => e.assignedTo === null || e.assignedTo === userId;

export function buildDailyPush(entries: readonly CalendarEntry[], today: ISODate, userId: string, iconOf: (hatId: string) => string = () => ""): PushMessage | null {
  const mine = entries.filter((e) => forMe(e, userId));
  const review = buildReview(mine, reviewRange("today", today), today);
  const todays = review.byDay.flatMap((g) => g.rows).filter((r) => !r.done);
  const prep = review.startNow.flatMap((g) => g.rows).filter((r) => !r.done);
  const overdue = review.needsAttention.length;

  const items = [...todays, ...prep];
  if (items.length === 0 && overdue === 0) return null;

  const label = (r: (typeof items)[number]) => {
    const open = r.checklist.filter((c) => !c.done).length;
    const list = r.checklist.length ? ` (${open} of ${r.checklist.length} to check)` : "";
    return `${iconOf(r.hatId)}${r.title}${r.time ? ` ${formatWallTime(r.time)}` : ""}${list}`;
  };
  const listed = items.slice(0, MAX_LISTED).map(label);
  const more = items.length - listed.length;
  const lines = [listed.join(" · ") + (more > 0 ? ` +${more} more` : "")].filter(Boolean);
  if (overdue > 0) lines.push(`${overdue} past ${overdue === 1 ? "item needs" : "items need"} attention`);

  const tasks = items.filter(hasOpenWork).length;
  const title = items.length === 0 ? "Catch up" : tasks === 0 ? "Today" : `Today: ${tasks} ${tasks === 1 ? "thing" : "things"} to do`;
  let body = lines.join("\n");
  if (body.length > MAX_BODY) body = `${body.slice(0, MAX_BODY - 1)}…`;
  return { title, body, url: "/review", tag: `daily-${today}` };
}
