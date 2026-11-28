/** Hat look: a small base palette and a curated emoji set (no RGB picking needed). */

export const HAT_COLORS = [
  { name: "Slate", hex: "#64748b" },
  { name: "Red", hex: "#dc2626" },
  { name: "Orange", hex: "#ea580c" },
  { name: "Amber", hex: "#d97706" },
  { name: "Green", hex: "#16a34a" },
  { name: "Teal", hex: "#0d9488" },
  { name: "Cyan", hex: "#0891b2" },
  { name: "Blue", hex: "#2563eb" },
  { name: "Violet", hex: "#7c3aed" },
  { name: "Pink", hex: "#db2777" },
] as const;

export const DEFAULT_HAT_COLOR = HAT_COLORS[0].hex;

/** Name of a palette color, or null for a custom color. */
export function paletteName(hex: string): string | null {
  return HAT_COLORS.find((c) => c.hex === hex.toLowerCase())?.name ?? null;
}

export const HAT_EMOJI: { group: string; emoji: string[] }[] = [
  { group: "Pets & nature", emoji: ["🐶", "🐱", "🐾", "🐟", "🐦", "🐴", "🌱", "🌻"] },
  { group: "Home", emoji: ["🏠", "🛠️", "🧹", "🧺", "🍳", "🛒", "🚗", "💡"] },
  { group: "Work & school", emoji: ["💼", "💻", "🎓", "📚", "✏️", "📊", "📅", "📌"] },
  { group: "Health & self", emoji: ["❤️", "🩺", "💊", "🏃", "🧘", "🦷", "😴", "⭐"] },
  { group: "Money & life", emoji: ["💰", "🧾", "✈️", "🎁", "🎉", "💍", "👶", "🎮"] },
  { group: "Holidays", emoji: ["🦃", "🎄", "🎃", "🇺🇸", "🎆", "🐣", "💝", "☘️"] },
];

export interface HatLook {
  color: string;
  icon: string | null;
  showColor: boolean;
}

/** Accepts the snake_case DB row shape too. */
export function hatLook(h: { color: string; icon?: string | null; show_color?: boolean; showColor?: boolean }): HatLook {
  return { color: h.color, icon: h.icon ?? null, showColor: h.showColor ?? h.show_color ?? true };
}

/** Title prefix for places that only take text (calendar events, <option>s, notifications). */
export function hatPrefix(h: { icon?: string | null } | undefined | null): string {
  return h?.icon ? `${h.icon} ` : "";
}
