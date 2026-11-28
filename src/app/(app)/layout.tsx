import Link from "next/link";
import { DEFAULT_AFTER_LOGIN } from "@/lib/auth/paths";
import { requireUserId } from "@/lib/auth/session";
import { APP_NAME } from "@/lib/config";
import { signOut } from "./actions";
import { NavLinks, SettingsGear, TabBar } from "./NavLinks";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { userId, supabase } = await requireUserId();
  const { data: profile } = await supabase.from("profiles").select("display_name, theme").eq("id", userId).single();
  const theme = profile?.theme === "light" || profile?.theme === "dark" ? profile.theme : "system";

  return (
    // data-theme drives the palette in globals.css (dark / light / follow the device).
    <div className="min-h-dvh" data-theme={theme}>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur" style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-2.5 sm:py-3">
          <Link href={DEFAULT_AFTER_LOGIN} className="font-semibold">
            {APP_NAME}
          </Link>
          <div className="flex-1">
            <NavLinks />
          </div>
          {/* Phones: quick "new item". Larger screens: name + sign out (phones sign out in Settings). */}
          <Link
            href="/items/new"
            aria-label="New item"
            className="flex size-9 items-center justify-center rounded-full bg-slate-900 text-xl leading-none text-white sm:hidden"
          >
            +
          </Link>
          <div className="hidden items-center gap-1 text-sm sm:flex">
            <span className="mr-1 text-slate-600">{profile?.display_name}</span>
            <SettingsGear />
            <form action={signOut}>
              <button type="submit" className="rounded-md px-2 py-1 text-slate-700 hover:bg-slate-100">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pt-4 pb-28 sm:py-6" style={{ paddingLeft: "max(1rem, env(safe-area-inset-left))", paddingRight: "max(1rem, env(safe-area-inset-right))" }}>
        {children}
      </main>
      <TabBar />
    </div>
  );
}
