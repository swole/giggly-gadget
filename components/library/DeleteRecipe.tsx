"use client";

import { useRef, useState } from "react";
import { TrashIcon } from "@/components/icons";
import { Sheet } from "@/components/ui/Sheet";
import type { PlanStats } from "@/lib/library/status";
import { spokenDay, todayInTz } from "@/lib/week";
import { deleteSoon } from "./delete-soon";

/** The bin on a recipe's page. Says what goes with it first; Undo then waits on the page it returns to. */
export function DeleteRecipe({ id, title, stats, onGone }: { id: string; title: string; stats: PlanStats; onGone: () => void }) {
  const [asking, setAsking] = useState(false);
  const ahead = stats.times - stats.eaten;
  const leaving = useRef(false);

  function remove() {
    // A second tap before the sheet has gone would go back twice.
    if (leaving.current) return;
    leaving.current = true;
    setAsking(false);
    deleteSoon({ id, title, ahead });
    onGone();
  }

  return (
    <>
      <button
        onClick={() => {
          leaving.current = false;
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
          onClose={() => setAsking(false)}
          footer={
            <div className="flex gap-2">
              <button className="btn btn-quiet flex-1" onClick={() => setAsking(false)}>
                Keep it
              </button>
              <button className="btn btn-danger flex-1" onClick={remove}>
                Delete
              </button>
            </div>
          }
        >
          <div className="space-y-2 pb-1 text-[15px] leading-relaxed text-body">
            {stats.next && (
              <p className="font-semibold text-ink">
                {ahead > 1 ? `It is on the plan ${ahead} more times, next ${spokenDay(stats.next, todayInTz())}. Those meals come off,` : `It is on the plan ${spokenDay(stats.next, todayInTz())}. That meal comes off,`} and its ingredients leave the shopping list.
              </p>
            )}
            {stats.eaten > 0 && <p>Past weeks keep its name, so you can still see what you had.</p>}
            <p>You get a few seconds to undo. After that it waits in the Notion trash for 30 days.</p>
          </div>
        </Sheet>
      )}
    </>
  );
}
