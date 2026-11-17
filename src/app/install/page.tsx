import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@/lib/config";

export const metadata: Metadata = { title: "Install on iPhone" };

function ShareIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-label="Share" className="inline-block align-text-bottom">
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}

/** Public help page: how to add the app to the iPhone home screen. */
export default function InstallPage() {
  return (
    <main className="mx-auto max-w-xl space-y-6 px-4 py-8" style={{ paddingTop: "max(2rem, env(safe-area-inset-top))" }}>
      <div>
        <Link href="/calendar" className="text-sm text-slate-600 hover:underline">
          ← {APP_NAME}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Install {APP_NAME} on your iPhone</h1>
        <p className="mt-1 text-slate-600">It gets its own icon and opens full-screen, like an app. No App Store needed.</p>
      </div>

      <ol className="space-y-4">
        <li className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="font-medium">1. Open {APP_NAME} in Safari</p>
          <p className="mt-1 text-sm text-slate-600">
            Go to <span className="font-medium">mindclear.app</span> in <span className="font-medium">Safari</span> (other browsers can&apos;t add web apps to the home screen on older iOS).
          </p>
        </li>
        <li className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="font-medium">
            2. Tap Share <ShareIcon />
          </p>
          <p className="mt-1 text-sm text-slate-600">It&apos;s at the bottom of the screen (or the top on iPad).</p>
        </li>
        <li className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="font-medium">3. Tap &ldquo;Add to Home Screen&rdquo;</p>
          <p className="mt-1 text-sm text-slate-600">
            Scroll down the share sheet if you don&apos;t see it. Keep the name &ldquo;{APP_NAME}&rdquo;. If you see{" "}
            <span className="font-medium">Open as Web App</span>, leave it <span className="font-medium">on</span> (full-screen, and needed for reminders
            later). Then tap <span className="font-medium">Add</span>.
          </p>
        </li>
        <li className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="font-medium">4. Open it from the home screen and sign in with the code</p>
          <p className="mt-1 text-sm text-slate-600">
            The home-screen app keeps its own sign-in, separate from Safari. Enter your email, then <span className="font-medium">type the code</span> from the email
            (tapping the email&apos;s button would sign in Safari instead). You only need to do this once.
          </p>
        </li>
      </ol>

      <p className="text-sm text-slate-500">
        On Android: open it in Chrome, tap ⋮, then <span className="font-medium">Add to Home screen</span> (or <span className="font-medium">Install app</span>).
      </p>
    </main>
  );
}
