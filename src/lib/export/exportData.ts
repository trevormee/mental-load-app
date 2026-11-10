/**
 * JSON export (SPEC §9): everything the signed-in user can see, read through RLS.
 * The free Supabase plan has no automatic backups, so this is the backup.
 */
import type { createClient } from "@/lib/supabase/server";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export const EXPORT_VERSION = 1;

/** Tables included, in a restore-friendly order (parents before children). */
export const EXPORT_TABLES = [
  "households",
  "profiles",
  "hats",
  "items",
  "prep_steps",
  "occurrence_overrides",
  "completions",
  "goals",
  "goal_checkins",
  "newsletter_prefs",
] as const;
export type ExportTable = (typeof EXPORT_TABLES)[number];

export interface ExportFile {
  app: "mental-load";
  version: number;
  exportedAt: string;
  exportedBy: string;
  counts: Record<ExportTable, number>;
  data: Record<ExportTable, unknown[]>;
}

const PAGE = 1000;

/** Reads a whole table in pages (PostgREST caps a single response). */
async function readAll(supabase: Supabase, table: ExportTable): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .order(table === "goals" || table === "newsletter_prefs" ? (table === "goals" ? "item_id" : "user_id") : "id")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`export: ${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

export async function buildExport(supabase: Supabase, userId: string, now = new Date()): Promise<ExportFile> {
  const results = await Promise.all(EXPORT_TABLES.map((t) => readAll(supabase, t)));
  const data = Object.fromEntries(EXPORT_TABLES.map((t, i) => [t, results[i]!])) as Record<ExportTable, unknown[]>;
  const counts = Object.fromEntries(EXPORT_TABLES.map((t) => [t, data[t].length])) as Record<ExportTable, number>;
  return { app: "mental-load", version: EXPORT_VERSION, exportedAt: now.toISOString(), exportedBy: userId, counts, data };
}
