import type { Metadata } from "next";
import { safeNextPath } from "@/lib/auth/paths";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in · Mental Load" };

const ERRORS: Record<string, string> = {
  link: "That sign-in link didn't work. It may have expired, already been used, or been opened in a different browser. Request a new one below.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const errorMessage = error ? (ERRORS[error] ?? ERRORS.link) : null;

  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Mental Load</h1>
        <p className="mt-1 text-sm text-slate-600">Sign in with a link sent to your email. No password needed.</p>
        {errorMessage && (
          <p role="alert" className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            {errorMessage}
          </p>
        )}
        <div className="mt-6">
          <LoginForm next={safeNextPath(next)} />
        </div>
      </div>
    </main>
  );
}
