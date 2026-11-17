/**
 * The MindClear app icon, drawn for next/og ImageResponse (Satori): a white ring with a green
 * check on slate. Full-bleed background so iOS/Android masks look right; the mark stays
 * inside the central safe zone for "maskable" icons.
 */
export const BRAND = { background: "#0f172a", ring: "#ffffff", check: "#4ade80" };

export function IconArt({ size }: { size: number }) {
  const mark = Math.round(size * 0.6);
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: BRAND.background }}>
      <svg width={mark} height={mark} viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="27" fill="none" stroke={BRAND.ring} strokeWidth="5" />
        <path d="M19 33 L28 42 L45 23" fill="none" stroke={BRAND.check} strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
