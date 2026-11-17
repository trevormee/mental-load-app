import type { Metadata } from "next";
import Link from "next/link";
import { requireUserId } from "@/lib/auth/session";
import { APP_NAME } from "@/lib/config";
import { signOut } from "../actions";
import { DisplayNameForm, HatsEditor } from "./SettingsForms";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { userId, supabase } = await requireUserId();
  const [{ data: profile }, { data: household }, { data: members }, { data: hats }] = await Promise.all([
    supabase.from("profiles").select("display_name, email").eq("id", userId).single(),
    supabase.from("households").select("name, timezone").single(),
    supabase.from("profiles").select("id, display_name").order("display_name"),
    supabase.from("hats").select("id, name, color, default_visibility").order("sort_order"),
  ]);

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
        </dl>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-medium">Household</h2>
        <dl className="mt-2 grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
          <dt className="text-slate-500">Name</dt>
          <dd>{household?.name}</dd>
          <dt className="text-slate-500">Timezone</dt>
          <dd>{household?.timezone}</dd>
          <dt className="text-slate-500">Members</dt>
          <dd>{members?.map((m) => m.display_name).join(", ")}</dd>
        </dl>
        <p className="mt-3 text-xs text-slate-500">Inviting someone to your household comes in Phase 4.</p>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-medium">Hats</h2>
        <HatsEditor
          hats={(hats ?? []).map((h) => ({
            id: h.id,
            name: h.name,
            color: h.color,
            defaultVisibility: h.default_visibility as "private" | "shared",
          }))}
        />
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
