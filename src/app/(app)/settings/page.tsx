import type { Metadata } from "next";
import { requireUserId } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Settings · Mental Load" };

export default async function SettingsPage() {
  const { userId, supabase } = await requireUserId();
  const [{ data: profile }, { data: household }, { data: members }, { data: hats }] = await Promise.all([
    supabase.from("profiles").select("display_name, email").eq("id", userId).single(),
    supabase.from("households").select("name, timezone").single(),
    supabase.from("profiles").select("id, display_name").order("display_name"),
    supabase.from("hats").select("id, name, color, default_visibility").order("sort_order"),
  ]);

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">Settings</h1>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-medium">Account</h2>
        <dl className="mt-2 grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
          <dt className="text-slate-500">Name</dt>
          <dd>{profile?.display_name}</dd>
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
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="font-medium">Hats</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {hats?.map((h) => (
            <li key={h.id} className="flex items-center gap-2">
              <span className="inline-block size-3 rounded-full" style={{ backgroundColor: h.color }} aria-hidden />
              <span>{h.name}</span>
              <span className="text-slate-500">· {h.default_visibility === "shared" ? "shared by default" : "private by default"}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">Editing hats and JSON export come later in Phase 1.</p>
      </section>
    </div>
  );
}
