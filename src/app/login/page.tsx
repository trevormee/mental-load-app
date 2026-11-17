import type { Metadata } from "next";
import Link from "next/link";
import { safeNextPath } from "@/lib/auth/paths";
import { APP_NAME } from "@/lib/config";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  link: "That sign-in link didn't work. It may have expired or already been used. Request a new one below.",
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
        <h1 className="text-xl font-semibold">{APP_NAME}</h1>
        <p className="mt-1 text-sm text-slate-600">Sign in with a code sent to your email. No password needed.</p>
        {errorMessage && (
          <p role="alert" className="mt-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            {errorMessage}
          </p>
        )}
        <div className="mt-6">
          <LoginForm next={safeNextPath(next)} />
        </div>
        <p className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
          <Link href="/install" className="underline">
            Add {APP_NAME} to your iPhone home screen
          </Link>
        </p>
      </div>
    </main>
  );
}
