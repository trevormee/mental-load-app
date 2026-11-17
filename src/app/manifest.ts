import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand/IconArt";
import { DEFAULT_AFTER_LOGIN } from "@/lib/auth/paths";
import { APP_NAME } from "@/lib/config";

/** Web app manifest: lets the app be added to the home screen and open full-screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description: "Your household's calendar, prep steps, done log and goals.",
    start_url: DEFAULT_AFTER_LOGIN,
    scope: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: BRAND.background,
    icons: [
      { src: "/icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
