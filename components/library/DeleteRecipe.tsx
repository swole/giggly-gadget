"use client";

import { useEffect, useRef, useState } from "react";
import { TrashIcon } from "@/components/icons";
import { Sheet } from "@/components/ui/Sheet";
import type { PlanStats } from "@/lib/library/status";
import { spokenDay, todayInTz } from "@/lib/week";
import { deleteRecipe, type Coming } from "./facts";

/** The bin on a recipe's page. Says what goes with it, waits for the answer, and leaves only once the dish is gone. */
export function DeleteRecipe({ id, title, stats, onGone }: { id: string; title: string; stats: PlanStats; onGone: () => void }) {
  const [asking, setAsking] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** What the server says is planned, once it has said this page was behind. */
  const [now, setNow] = useState<Coming | null>(null);
  const { ahead, next } = now ?? { ahead: stats.times - stats.eaten, next: stats.next };
  const busy = useRef(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  async function remove() {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    setError(null);
    const answer = await deleteRecipe(id, ahead);
    busy.current = false;
    if (!here.current) return; // left with the phone's own Back: going back again would skip a page
    setSending(false);
    if (answer.coming) setNow(answer.coming);
    if (answer.error) return setError(answer.error);
    setAsking(false);
    onGone();
  }

  return (
    <>
      <button
        onClick={() => {
          setError(null);
          setAsking(true);
        }}
        className="icon-btn btn-weave"
        aria-label={`Delete ${title}`}
      >
        <TrashIcon size={20} />
      </button>
      {asking && (
        <Sheet
          title="Delete this recipe?"
          sub={title}
          onClose={() => {
            if (!busy.current) setAsking(false);
          }}
          footer={
            <div className="flex gap-2">
              <button className="btn btn-quiet flex-1" onClick={() => setAsking(false)} disabled={sending}>
                Keep it
              </button>
              <button className="btn btn-danger flex-1" onClick={() => void remove()} disabled={sending}>
                {sending ? "Deleting…" : "Delete"}
              </button>
            </div>
          }
        >
          <div className="space-y-2 pb-1 text-[15px] leading-relaxed text-body">
            {error && (
              <p role="alert" className="font-semibold text-chilli">
                {error}
              </p>
            )}
            {next && (
              <p className="font-semibold text-ink">
                {ahead > 1 ? `It is on the plan ${ahead} more times, next ${spokenDay(next, todayInTz())}. Those meals come off,` : `It is on the plan ${spokenDay(next, todayInTz())}. That meal comes off,`} and its ingredients leave the shopping list.
              </p>
            )}
            {stats.eaten > 0 && <p>Past weeks keep its name, so you can still see what you had.</p>}
            <p>The recipe stays in the Notion trash for 30 days.</p>
          </div>
        </Sheet>
      )}
    </>
  );
}
