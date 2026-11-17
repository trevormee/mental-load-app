import { ImageResponse } from "next/og";
import { IconArt } from "@/lib/brand/IconArt";

// Generated at build time: /icon/32 (browser tab), /icon/192 and /icon/512 (web app manifest).
const SIZES = [32, 192, 512] as const;

export function generateImageMetadata() {
  return SIZES.map((s) => ({ id: String(s), size: { width: s, height: s }, contentType: "image/png" }));
}

export default async function Icon({ id }: { id: string | Promise<string> }) {
  const size = Number(await id);
  return new ImageResponse(<IconArt size={size} />, { width: size, height: size });
}
