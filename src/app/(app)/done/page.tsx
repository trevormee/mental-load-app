import type { Metadata } from "next";

export const metadata: Metadata = { title: "Done log · Mental Load" };

export default function Page() {
  return (
    <div>
      <h1 className="text-2xl font-semibold">Done log</h1>
      <p className="mt-2 text-slate-600">Check-offs and the done log arrive in step 8.</p>
    </div>
  );
}
