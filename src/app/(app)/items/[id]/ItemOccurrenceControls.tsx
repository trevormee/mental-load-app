"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { DoneToggle } from "@/components/DoneToggle";
import { OccurrenceControls } from "@/components/OccurrenceControls";
import type { CompletionTarget } from "../completionActions";
import { resetOccurrence } from "../occurrenceActions";

/** Skip/move controls on the item page; refreshes the server-rendered page after a change. */
export function ItemOccurrenceControls(props: { itemId: string; occurrenceDate: string; date: string; time: string | null; moved: boolean }) {
  const router = useRouter();
  return <OccurrenceControls {...props} onChanged={() => router.refresh()} />;
}

export function UndoSkipButton({ itemId, occurrenceDate }: { itemId: string; occurrenceDate: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-60"
      onClick={() =>
        start(async () => {
          await resetOccurrence(itemId, occurrenceDate);
          router.refresh();
        })
      }
    >
      {pending ? "Restoring…" : "Restore"}
    </button>
  );
}

/** Done toggle on the item page; refreshes the server-rendered page after a change. */
export function ItemDoneToggle(props: { target: CompletionTarget; done: boolean; doneByName?: string | null; size?: "sm" | "md"; allowNote?: boolean; infoOnly?: boolean; doneWithParent?: boolean }) {
  const router = useRouter();
  return <DoneToggle {...props} onChanged={() => router.refresh()} />;
}
