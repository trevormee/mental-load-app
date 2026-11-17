"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelInvite, inviteMember, resendInvite, type HouseholdResult } from "./householdActions";

export interface MemberView {
  id: string;
  name: string;
  email: string;
  isMe: boolean;
  /** Invited, but hasn't joined (signed in through the app) yet. */
  pending: boolean;
}

const input = "rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm";
const small = "rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-60";

function Result({ r }: { r: HouseholdResult | null }) {
  if (!r) return null;
  return (
    <p role={r.ok ? "status" : "alert"} className={`text-sm ${r.ok ? "text-green-700" : "text-red-700"}`}>
      {r.message}
    </p>
  );
}

function MemberRow({ m }: { m: MemberView }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<HouseholdResult | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  // Only changes to membership need a page refresh (resending an email changes nothing).
  const run = (fn: () => Promise<HouseholdResult>, refresh: boolean) =>
    start(async () => {
      const r = await fn();
      setResult(r);
      if (r.ok && refresh) router.refresh();
    });

  return (
    <li className="py-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium">{m.name}</span>
        {m.isMe && <span className="text-xs text-slate-500">(you)</span>}
        <span className="text-sm text-slate-500">{m.email}</span>
        {m.pending && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">Invited · hasn&apos;t joined yet</span>}
      </div>
      {m.pending && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <button type="button" className={small} disabled={pending} onClick={() => run(() => resendInvite(m.id), false)}>
            Resend sign-in email
          </button>
          {!confirmCancel ? (
            <button type="button" className={small} disabled={pending} onClick={() => setConfirmCancel(true)}>
              Cancel invite
            </button>
          ) : (
            <span className="inline-flex items-center gap-2 text-xs">
              Cancel {m.name}&apos;s invite?
              <button type="button" className="rounded-md bg-red-700 px-2 py-1 text-white disabled:opacity-60" disabled={pending} onClick={() => run(() => cancelInvite(m.id), true)}>
                Yes, cancel
              </button>
              <button type="button" className={small} onClick={() => setConfirmCancel(false)}>
                No
              </button>
            </span>
          )}
        </div>
      )}
      <Result r={result} />
    </li>
  );
}

export function HouseholdMembers({ members }: { members: MemberView[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<HouseholdResult | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-slate-100">
        {members.map((m) => (
          <MemberRow key={m.id} m={m} />
        ))}
      </ul>
      <form
        aria-label="Invite someone"
        className="space-y-2 rounded-md bg-slate-50 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await inviteMember({ name, email });
            setResult(r);
            if (r.ok) {
              setName("");
              setEmail("");
              router.refresh();
            }
          });
        }}
      >
        <p className="text-sm font-medium text-slate-700">Invite someone to your household</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-slate-600">
            Name
            <input className={`${input} block w-40`} value={name} maxLength={60} placeholder="Optional" onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="text-xs text-slate-600">
            Email
            <input type="email" required className={`${input} block w-64`} value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <button type="submit" disabled={pending} className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60">
            {pending ? "Sending…" : "Send invite"}
          </button>
        </div>
        <p className="text-xs text-slate-500">
          They&apos;ll get an email from MindClear. They&apos;ll see your <span className="font-medium">shared</span> items (Home and Pets by default), never your private ones.
        </p>
        <Result r={result} />
      </form>
    </div>
  );
}
