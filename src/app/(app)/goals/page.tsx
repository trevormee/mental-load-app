import type { Metadata } from "next";

export const metadata: Metadata = { title: "Goals · Mental Load" };

export default function Page() {
  return (
    <div>
      <h1 className="text-2xl font-semibold">Goals</h1>
      <p className="mt-2 text-slate-600">Goals and check-ins arrive in step 9.</p>
    </div>
  );
}
