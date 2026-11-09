import type { Metadata } from "next";

export const metadata: Metadata = { title: "Items · Mental Load" };

export default function Page() {
  return (
    <div>
      <h1 className="text-2xl font-semibold">Items</h1>
      <p className="mt-2 text-slate-600">Creating and editing items arrives in step 5.</p>
    </div>
  );
}
