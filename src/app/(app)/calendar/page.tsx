import type { Metadata } from "next";

export const metadata: Metadata = { title: "Calendar · Mental Load" };

export default function Page() {
  return (
    <div>
      <h1 className="text-2xl font-semibold">Calendar</h1>
      <p className="mt-2 text-slate-600">Month, week and day views arrive in step 6.</p>
    </div>
  );
}
