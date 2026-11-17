/** User-facing app name. (Repo, package and database names stay "mental-load".) */
export const APP_NAME = "MindClear";

/** Household timezone. All calendar math is done in this zone. */
export const HOUSEHOLD_TZ = process.env.APP_TIMEZONE ?? "America/Chicago";
