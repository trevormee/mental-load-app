import Link from "next/link";
import { HatDot } from "@/components/HatChip";
import type { Database } from "@/lib/db/database.types";
import { goalChart } from "@/lib/goals/chart";
import {
  checkinDue,
  describeGoal,
  evaluateGoal,
  periodLabel,
  recentPeriods,
  withUnit,
  type Goal,
  type GoalDirection,
  type GoalPeriod,
} from "@/lib/goals/goals";
import { CheckinForm, DeleteCheckinButton } from "./CheckinForm";

type GoalRow = Database["public"]["Tables"]["goals"]["Row"];
type CheckinRow = Database["public"]["Tables"]["goal_checkins"]["Row"];

export function toGoal(row: GoalRow): Goal {
  return {
    targetValue: Number(row.target_value),
    unit: row.unit,
    direction: row.direction as GoalDirection,
    period: row.period as GoalPeriod,
    baselineValue: row.baseline_value === null ? null : Number(row.baseline_value),
  };
}

function GoalChart({ goal, summary }: { goal: Goal; summary: ReturnType<typeof evaluateGoal> }) {
  const g = goalChart(goal, summary, (p) => periodLabel(p, goal.period).replace(/^Week of /, ""));
  if (!g) return null;
  const line = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const start = g.points[0]!;
  const targetPts = [start, ...g.points.filter((p) => p.ey !== null).map((p) => ({ x: p.x, y: p.ey! }))];
  const labelEvery = Math.ceil(g.points.length / 6);
  return (
    <figure className="overflow-x-auto">
      <svg viewBox={`0 0 ${g.width} ${g.height}`} className="h-auto w-full max-w-xl min-w-[300px]" role="img" aria-label="Progress chart: readings compared with the target">
        {g.yTicks.map((t) => (
          <g key={t.y}>
            <line x1={44} x2={g.width - 44} y1={t.y} y2={t.y} style={{ stroke: "var(--color-slate-200)" }} />
            <text x={40} y={t.y + 4} textAnchor="end" className="fill-slate-500 text-[13px]">
              {(Math.round(t.value * 10) / 10).toLocaleString("en-US")}
            </text>
          </g>
        ))}
        {g.band && <rect x={44} width={g.width - 88} y={g.band.yTop} height={g.band.yBottom - g.band.yTop} className="fill-green-100" />}
        {!g.band && targetPts.length > 1 && <path d={line(targetPts)} fill="none" style={{ stroke: "var(--color-slate-400)" }} strokeWidth={2} strokeDasharray="6 5" />}
        <path d={line(g.points)} fill="none" style={{ stroke: "var(--color-slate-900)" }} strokeWidth={2.5} />
        {g.points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={5} className={p.met === null ? "fill-slate-400" : p.met ? "fill-green-600" : "fill-amber-500"}>
              {/* One string child: React 19 needs <title> to have a single text node. */}
              <title>{`${p.label}: ${p.value}${p.expected !== null ? ` (target ${Math.round(p.expected * 100) / 100})` : ""}`}</title>
            </circle>
            {i % labelEvery === 0 && (
              <text x={p.x} y={g.height - 8} textAnchor="middle" className="fill-slate-500 text-[13px]">
                {p.label}
              </text>
            )}
          </g>
        ))}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-4 text-xs text-slate-500">
        <span>● readings (green = on target, amber = behind)</span>
        <span>{g.band ? "shaded = allowed range" : "dashed = target path"}</span>
      </figcaption>
    </figure>
  );
}

export function GoalCard({
  item,
  hat,
  goalRow,
  checkins,
  today,
  showTitle = true,
}: {
  item: { id: string; title: string };
  hat?: { name: string; color: string };
  goalRow: GoalRow;
  checkins: CheckinRow[];
  today: string;
  showTitle?: boolean;
}) {
  const goal = toGoal(goalRow);
  const readings = checkins.map((c) => ({ periodStart: c.period_start, value: Number(c.value), note: c.note }));
  const summary = evaluateGoal(goal, readings);
  const due = checkinDue(goal, readings, today);
  const byPeriod = new Map(checkins.map((c) => [c.period_start, c]));
  const periods = recentPeriods(today, goal.period, 6).map((start) => {
    const c = byPeriod.get(start);
    return { start, label: periodLabel(start, goal.period), value: c ? Number(c.value) : null, note: c?.note ?? null };
  });
  const evaluatedByPeriod = new Map(summary.rows.map((r) => [r.periodStart, r]));
  const history = [...checkins].sort((a, b) => b.period_start.localeCompare(a.period_start)).slice(0, 12);

  return (
    <article className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
      {showTitle && (
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            {hat && <HatDot hat={hat} />}
            <Link href={`/items/${item.id}`} className="hover:underline">
              {item.title}
            </Link>
          </h2>
          <span className="text-sm text-slate-600">{describeGoal(goal)}</span>
        </div>
      )}
      {!showTitle && <p className="text-sm font-medium text-slate-700">{describeGoal(goal)}</p>}

      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-xs text-slate-500">Start</dt>
          <dd className="font-medium">{summary.start !== null ? withUnit(summary.start, goal.unit) : "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Latest</dt>
          <dd className="font-medium">{summary.latest !== null ? withUnit(summary.latest, goal.unit) : "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Change</dt>
          <dd className="font-medium">
            {summary.totalChange !== null ? `${summary.totalChange > 0 ? "+" : ""}${withUnit(summary.totalChange, goal.unit)}` : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">On target</dt>
          <dd className="font-medium">{summary.periodsEvaluated ? `${summary.periodsMet} of ${summary.periodsEvaluated}` : "—"}</dd>
        </div>
      </dl>

      <div className={`rounded-md p-3 ${due ? "bg-amber-50" : "bg-slate-50"}`}>
        <p className="mb-2 text-sm font-medium text-slate-700">
          {due ? `Check-in due for ${periods[0]!.label}` : `Checked in for ${periods[0]!.label}`}
        </p>
        <CheckinForm itemId={item.id} unit={goal.unit} periods={periods} />
      </div>

      <GoalChart goal={goal} summary={summary} />

      {history.length > 0 && (
        <details>
          <summary className="cursor-pointer text-sm text-slate-600">Check-in history ({checkins.length})</summary>
          <ul className="mt-2 divide-y divide-slate-100 text-sm">
            {history.map((c) => {
              const ev = evaluatedByPeriod.get(c.period_start);
              return (
                <li key={c.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5">
                  <span className="w-28 text-slate-500">{periodLabel(c.period_start, goal.period)}</span>
                  <span className="font-medium">{withUnit(Number(c.value), goal.unit)}</span>
                  {ev?.change != null && (
                    <span className={ev.met ? "text-green-700" : "text-amber-700"}>
                      {ev.change > 0 ? "+" : ""}
                      {withUnit(ev.change, goal.unit)} · {ev.met ? "on target" : `${withUnit(ev.shortBy, goal.unit)} short`}
                    </span>
                  )}
                  {ev?.met === null && <span className="text-slate-500">starting point</span>}
                  {c.note && <span className="text-slate-600">“{c.note}”</span>}
                  <span className="ml-auto">
                    <DeleteCheckinButton id={c.id} itemId={item.id} />
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </article>
  );
}
