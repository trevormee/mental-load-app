import { hatLook } from "@/lib/hats/appearance";

type HatLike = { color: string; icon?: string | null; show_color?: boolean; showColor?: boolean };

/**
 * A hat's mark: a color dot, its emoji, or the emoji on a tinted circle of the hat color.
 * Falls back to the plain dot when the hat has no icon.
 */
export function HatDot({ hat, className = "" }: { hat: HatLike; className?: string }) {
  const { color, icon, showColor } = hatLook(hat);
  if (!icon) {
    return <span aria-hidden className={`inline-block size-2.5 shrink-0 rounded-full ${className}`} style={{ backgroundColor: color }} />;
  }
  // Keep the dot's 10px line footprint so callers' alignment (e.g. mt-1.5) still works.
  return (
    <span aria-hidden className={`relative inline-block h-2.5 shrink-0 ${showColor ? "w-5" : "w-4"} ${className}`}>
      <span
        className={`absolute top-1/2 left-1/2 inline-flex -translate-x-1/2 -translate-y-1/2 items-center justify-center leading-none ${
          showColor ? "size-5 rounded-full border text-[11px]" : "size-4 text-[13px]"
        }`}
        style={showColor ? { borderColor: color, backgroundColor: `color-mix(in srgb, ${color} 22%, transparent)` } : undefined}
      >
        {icon}
      </span>
    </span>
  );
}

export function HatChip({ name, hat }: { name: string; hat: HatLike }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700">
      <HatDot hat={hat} />
      {name}
    </span>
  );
}
