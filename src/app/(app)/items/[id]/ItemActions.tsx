"use client";

import { useActionState, useState } from "react";
import { deleteItem, setItemArchived, type DeleteItemState } from "../actions";

const btn = "rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60";

export function ArchiveButton({ id, archived }: { id: string; archived: boolean }) {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      className={btn}
      disabled={pending}
      onClick={async () => {
        setPending(true);
        try {
          await setItemArchived(id, !archived);
        } finally {
          setPending(false);
        }
      }}
    >
      {archived ? "Restore" : "Archive"}
    </button>
  );
}

export function DeleteButton({ id }: { id: string }) {
  const [confirming, setConfirming] = useState(false);
  const [state, formAction, pending] = useActionState<DeleteItemState, FormData>(deleteItem.bind(null, id), { status: "idle" });

  if (!confirming) {
    return (
      <button type="button" className={`${btn} text-red-700`} onClick={() => setConfirming(true)}>
        Delete
      </button>
    );
  }
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2 rounded-md bg-red-50 p-2 text-sm">
      <span className="text-red-900">Delete permanently, with its prep steps and done history?</span>
      <button type="submit" disabled={pending} className="rounded-md bg-red-700 px-3 py-1.5 text-white hover:bg-red-800 disabled:opacity-60">
        {pending ? "Deleting…" : "Yes, delete"}
      </button>
      <button type="button" className={btn} onClick={() => setConfirming(false)}>
        Cancel
      </button>
      {state.status === "error" && (
        <p role="alert" className="w-full text-red-800">
          {state.message}
        </p>
      )}
    </form>
  );
}
