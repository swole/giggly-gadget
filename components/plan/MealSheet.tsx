"use client";

// Everything about one planned meal: the note Shallaine reads, who eats, a swap, remove.

import Link from "next/link";
import { useState } from "react";
import type { LunchLocation, LunchLocationRow, LunchPerson, PlannedMeal } from "@/lib/plan/types";
import { LUNCH_PEOPLE } from "@/lib/plan/types";
import { LUNCH_PERSON_LABEL, lunchLocationOf } from "@/lib/plan/lunch";
import { eatersSentence, mealLabel, type MealTravel } from "@/lib/plan/travel";
import { EATERS, EATERS_LABEL, type Eaters } from "@/lib/portions";
import { ROLE_LABEL } from "@/lib/role";
import { BookIcon, ChevronRightIcon, EyeIcon, TrashIcon } from "@/components/icons";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { Die } from "./Die";

const HOW_FAR: readonly (readonly [LunchLocation, string])[] = [
  ["home", "At home"],
  ["office", "At the office"],
];

export function MealSheet({
  meal,
  title,
  travel,
  recipeHref,
  lunch,
  lunchReady,
  onSetLunch,
  onEaters,
  onNote,
  onSwap,
  onRemove,
  onClose,
}: {
  meal: PlannedMeal;
  title: string;
  travel: MealTravel;
  /** null for a one-off line. */
  recipeHref: string | null;
  lunch: LunchLocationRow[];
  lunchReady: boolean;
  onSetLunch: (p: LunchPerson, l: LunchLocation) => void;
  onEaters: (e: Eaters) => void;
  /** Called on close when the note changed. */
  onNote: (note: string | null) => void;
  onSwap: (() => void) | null;
  onRemove: () => void;
  onClose: () => void;
}) {
  // null until something is typed: the note can change on the other phone while this is open.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? meal.note ?? "";
  const cook = ROLE_LABEL.helper;
  const changed = draft !== null && draft.trim() !== (meal.note ?? "");

  function close() {
    if (changed) onNote(text.trim() || null);
    onClose();
  }
  const row = "flex min-h-[3.25rem] w-full items-center gap-3 text-left text-base font-medium";

  return (
    <Sheet
      title={title}
      sub={mealLabel(meal.planned_for, meal.slot)}
      onClose={close}
      footer={
        <button className="btn btn-primary w-full" onClick={close}>
          {changed ? (text.trim() ? `Save note for ${cook}` : "Remove the note") : "Done"}
        </button>
      }
    >
      <label htmlFor="meal-note" className="text-sm font-semibold text-ink">
        Note for {cook}
      </label>
      <textarea
        id="meal-note"
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        maxLength={240}
        rows={3}
        placeholder="Less salt. Use the pork ribs in the freezer."
        className="mt-1.5 block w-full resize-none rounded-2xl bg-yolk-tint px-4 py-3 text-base leading-snug text-ink outline-none placeholder:text-yolk-deep/60 focus:shadow-[inset_0_0_0_2px_var(--color-yolk)]"
      />
      <p className="mt-1.5 flex items-start gap-1.5 text-sm text-muted">
        <EyeIcon size={17} className="mt-0.5 shrink-0" />
        {cook} reads this next to the dish, on the Kitchen and Week pages.
      </p>

      <h3 className="mb-2 mt-5 text-sm font-semibold text-ink">Who eats</h3>
      {travel.away.length > 0 ? (
        <p className="rounded-2xl bg-page px-4 py-3 text-[15px] text-body">{eatersSentence(travel)} Change the trip to change this.</p>
      ) : (
        <Segmented label="Who eats" options={EATERS.map((e) => [e, EATERS_LABEL[e]] as const)} value={meal.eaters} onChange={onEaters} />
      )}

      {meal.slot === "lunch" && lunchReady && (
        <>
          <h3 className="mb-2 mt-5 text-sm font-semibold text-ink">Where lunch is eaten</h3>
          <div className="space-y-2">
            {LUNCH_PEOPLE.filter((p) => !travel.away.includes(p)).map((p) => (
              <div key={p} className="flex items-center gap-3">
                <span className="w-16 shrink-0 text-[15px] text-body">{LUNCH_PERSON_LABEL[p]}</span>
                <div className="flex-1">
                  <Segmented label={`${LUNCH_PERSON_LABEL[p]}’s lunch`} options={HOW_FAR} value={lunchLocationOf(lunch, meal.planned_for, p)} onChange={(l) => onSetLunch(p, l)} />
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="mt-5 divide-y divide-line-soft border-t border-line-soft">
        {recipeHref && (
          <Link href={recipeHref} onClick={() => changed && onNote(text.trim() || null)} className={`${row} text-ink`}>
            <BookIcon size={20} className="text-brand" />
            <span className="flex-1">Open the recipe</span>
            <ChevronRightIcon size={18} className="text-faint" />
          </Link>
        )}
        {onSwap && (
          <button className={`${row} text-ink`} onClick={onSwap}>
            <Die size={20} className="text-brand" />
            Swap for another dish
          </button>
        )}
        <button className={`${row} text-chilli`} onClick={onRemove}>
          <TrashIcon size={20} />
          Take off the plan
        </button>
      </div>
      <p className="pb-1 pt-2 text-sm text-muted">To move it, press and hold it on the plan, then drag.</p>
    </Sheet>
  );
}
