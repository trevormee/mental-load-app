"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteCompletion } from "../items/completionActions";

export function UndoCompletionButton({ id, itemId }: { id: string; itemId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        className="text-xs text-slate-500 underline hover:text-slate-800 disabled:opacity-60"
        onClick={() =>
          start(async () => {
            const res = await deleteCompletion(id, itemId);
            if (res.ok) router.refresh();
            else setError(res.message);
          })
        }
      >
        {pending ? "Undoing…" : "Undo"}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
