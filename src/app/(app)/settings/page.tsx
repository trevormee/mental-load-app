import type { Metadata } from "next";
import Link from "next/link";
import { requireUserId } from "@/lib/auth/session";
import { APP_NAME } from "@/lib/config";
import { signOut } from "../actions";
import { isPendingInvite } from "@/lib/auth/joined";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushConfigured } from "@/lib/push/server";
import { PushSettings } from "./PushSettings";
import { HouseholdMembers, type MemberView } from "./HouseholdMembers";
import type { Theme } from "@/lib/theme";
import { ITEM_TYPES } from "@/lib/items/input";
import type { ItemType } from "@/lib/occurrences";
import { DisplayNameForm, HatsEditor, NewItemDefaultsForm, ThemeForm } from "./SettingsForms";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { userId, supabase } = await requireUserId();
  const [{ data: profile }, { data: household }, { data: members }, { data: hats }] = await Promise.all([
    supabase.from("profiles").select("display_name, email, theme, default_item_type, default_hat_id").eq("id", userId).single(),
    supabase.from("households").select("name, timezone").single(),
    supabase.from("profiles").select("id, display_name, email").order("display_name"),
    supabase.from("hats").select("id, name, color, icon, show_color, info_only, default_visibility").order("sort_order"),
  ]);

  // Who was invited but hasn't joined yet (Auth admin API; only my household's members, from RLS above).
  const admin = createAdminClient();
  const memberViews: MemberView[] = await Promise.all(
    (members ?? []).map(async (m) => {
      const { data } = await admin.auth.admin.getUserById(m.id);
      return { id: m.id, name: m.display_name, email: m.email, isMe: m.id === userId, pending: data.user ? isPendingInvite(data.user) : false };
    }),
  );
  memberViews.sort((a, b) => Number(b.isMe) - Number(a.isMe) || a.name.localeCompare(b.name));

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-medium">Account</h2>
        <dl className="mt-2 grid grid-cols-[8rem_1fr] items-center gap-y-2 text-sm">
          <dt className="text-slate-500">Display name</dt>
          <dd>
            <DisplayNameForm initial={profile?.display_name ?? ""} />
          </dd>
          <dt className="text-slate-500">Email</dt>
          <dd>{profile?.email}</dd>
          <dt className="text-slate-500">Theme</dt>
          <dd>
            <ThemeForm initial={(profile?.theme as Theme | undefined) ?? "system"} />
          </dd>
          <dt className="text-slate-500">New items</dt>
          <dd>
            <NewItemDefaultsForm
              initialType={ITEM_TYPES.includes(profile?.default_item_type as ItemType) ? (profile!.default_item_type as ItemType) : null}
              initialHatId={profile?.default_hat_id ?? null}
              hats={(hats ?? []).map((h) => ({ id: h.id, name: h.name, icon: h.icon }))}
            />
            <p className="mt-1 text-xs text-slate-500">Pre-selected when you start a new item, e.g. Recurring + Home while adding house chores.</p>
          </dd>
        </dl>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-medium">Household</h2>
        <dl className="mt-2 grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
          <dt className="text-slate-500">Name</dt>
          <dd>{household?.name}</dd>
          <dt className="text-slate-500">Timezone</dt>
          <dd>{household?.timezone}</dd>
        </dl>
        <h3 className="mt-4 text-sm font-medium text-slate-700">Members</h3>
        <HouseholdMembers members={memberViews} />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-medium">Hats</h2>
        <HatsEditor
          hats={(hats ?? []).map((h) => ({
            id: h.id,
            name: h.name,
            color: h.color,
            icon: h.icon,
            showColor: h.show_color,
            infoOnly: h.info_only,
            defaultVisibility: h.default_visibility as "private" | "shared",
          }))}
        />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-medium">Notifications</h2>
        <PushSettings configured={pushConfigured()} />
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-medium">iPhone</h2>
        <p className="mt-1 text-sm text-slate-600">Add {APP_NAME} to your home screen so it opens like an app.</p>
        <Link href="/install" className="mt-2 inline-block text-sm text-blue-700 underline">
          How to install on iPhone
        </Link>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-medium">Export</h2>
        <p className="mt-1 text-sm text-slate-600">
          Download everything you can see (items, prep steps, done log, goals and check-ins) as a JSON file. The free database plan has no
          automatic backups, so do this about once a month and keep the file somewhere safe.
        </p>
        <a href="/api/export" download className="mt-3 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800">
          Download JSON export
        </a>
      </section>

      <form action={signOut}>
        <button type="submit" className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
          Sign out
        </button>
      </form>
    </div>
  );
}
