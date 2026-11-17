"use client";

import { useActionState, useState } from "react";
import { sendMagicLink, verifyCode, type CodeState, type LoginState } from "./actions";

const inputCls =
  "mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-base shadow-sm focus:border-slate-500 focus:ring-2 focus:ring-slate-300 focus:outline-none";
const primaryCls = "w-full rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60";

function CodeForm({ email, next, onRestart }: { email: string; next: string; onRestart: () => void }) {
  const [state, formAction, pending] = useActionState<CodeState, FormData>(verifyCode, { status: "idle" });
  return (
    <div className="space-y-4">
      <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-900">
        <p className="font-medium">Check your email</p>
        <p className="mt-1">
          We sent a sign-in email to <span className="font-medium">{email}</span>. Tap its button on any device, or type the code
          below. <span className="font-medium">On the iPhone home-screen app, use the code.</span>
        </p>
      </div>
      <form action={formAction} className="space-y-3">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <label htmlFor="code" className="block text-sm font-medium text-slate-700">
          Code from the email
        </label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]*"
          maxLength={12}
          required
          autoFocus
          className={`${inputCls} text-center font-mono text-lg tracking-[0.3em]`}
        />
        {state.status === "error" && (
          <p role="alert" className="text-sm text-red-700">
            {state.message}
          </p>
        )}
        <button type="submit" disabled={pending} className={primaryCls}>
          {pending ? "Checking…" : "Sign in with code"}
        </button>
      </form>
      <button type="button" onClick={onRestart} className="text-sm text-slate-600 underline">
        Use a different email or send a new code
      </button>
    </div>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(sendMagicLink, { status: "idle" });
  // "Use a different email" dismisses this particular result and shows the email form again.
  const [dismissed, setDismissed] = useState<LoginState | null>(null);

  if (state.status === "sent" && state !== dismissed) {
    return <CodeForm email={state.email} next={next} onRestart={() => setDismissed(state)} />;
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-slate-700">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          autoFocus
          defaultValue={state.status === "error" || state.status === "sent" ? state.email : undefined}
          className={inputCls}
        />
      </div>
      {state.status === "error" && (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className={primaryCls}>
        {pending ? "Sending…" : "Email me a sign-in code"}
      </button>
    </form>
  );
}
