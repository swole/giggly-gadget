"use client";

import { useState } from "react";
import { TrashIcon } from "@/components/icons";
import { Sheet } from "@/components/ui/Sheet";
import type { PlanStats } from "@/lib/library/status";
import { spokenDay, todayInTz } from "@/lib/week";
import { removeRecipe, restoreRecipe } from "./facts";

/** The bin on a recipe's page. Says what goes with it first, and keeps Undo up until it is closed. */
export function DeleteRecipe({ id, title, imageUrl, stats, onGone }: { id: string; title: string; imageUrl: string | null; stats: PlanStats; onGone: () => void }) {
  const [step, setStep] = useState<"closed" | "ask" | "deleting" | "gone" | "restoring">("closed");
  const [error, setError] = useState<string | null>(null);
  const busy = step === "deleting" || step === "restoring";

  function close() {
    if (busy) return;
    if (step === "gone") return onGone();
    setStep("closed");
    setError(null);
  }
  async function remove() {
    setError(null);
    setStep("deleting");
    const err = await removeRecipe(id);
    setError(err);
    setStep(err ? "ask" : "gone");
  }
  async function undo() {
    setError(null);
    setStep("restoring");
    const err = await restoreRecipe(id, imageUrl);
    setError(err);
    setStep(err ? "gone" : "closed");
  }

  const gone = step === "gone" || step === "restoring";
  const ahead = stats.times - stats.eaten;
  return (
    <>
      <button onClick={() => setStep("ask")} className="icon-btn btn-glass" aria-label={`Delete ${title}`}>
        <TrashIcon size={20} />
      </button>
      {step !== "closed" && (
        <Sheet
          title={gone ? "Recipe deleted" : "Delete this recipe?"}
          sub={title}
          onClose={close}
          footer={
            <div className="flex gap-2">
              {gone ? (
                <>
                  <button className="btn btn-quiet flex-1" onClick={() => void undo()} disabled={busy}>
                    {step === "restoring" ? "Bringing it back" : "Undo"}
                  </button>
                  <button className="btn btn-primary flex-1" onClick={close} disabled={busy}>
                    Done
                  </button>
                </>
              ) : (
                <>
                  <button className="btn btn-quiet flex-1" onClick={close} disabled={busy}>
                    Keep it
                  </button>
                  <button className="btn btn-danger flex-1" onClick={() => void remove()} disabled={busy}>
                    {step === "deleting" ? "Deleting" : "Delete"}
                  </button>
                </>
              )}
            </div>
          }
        >
          <div className="space-y-2 pb-1 text-[15px] leading-relaxed text-body">
            {gone ? (
              <p>Undo brings back everything. Once you close this, the recipe waits in the Notion trash for 30 days.</p>
            ) : (
              <>
                {stats.next && (
                  <p className="font-semibold text-ink">
                    {ahead > 1 ? `It is on the plan ${ahead} more times, next ${spokenDay(stats.next, todayInTz())}. Those meals come off,` : `It is on the plan ${spokenDay(stats.next, todayInTz())}. That meal comes off,`} and its ingredients leave the shopping list.
                  </p>
                )}
                {stats.eaten > 0 && <p>Past weeks keep its name, so you can still see what you had.</p>}
                <p>You can undo this on the next screen.</p>
              </>
            )}
            {error && <p role="alert" className="rounded-2xl bg-chilli-tint px-4 py-3 text-chilli">{error}</p>}
          </div>
        </Sheet>
      )}
    </>
  );
}
