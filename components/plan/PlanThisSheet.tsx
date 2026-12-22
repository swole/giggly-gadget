"use client";

// "Plan this" from a recipe page: pick a day (this week / next week), a meal and who eats,
// and it lands on the plan. Two taps for the common case (the dish's own mealtime is preselected).

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SLOTS, SLOT_LABEL, type Slot } from "@/lib/plan/types";
import { EATERS, EATERS_LABEL, type Eaters } from "@/lib/portions";
import { addDays, currentWeekMonday, DAY_SHORT, formatDayLabel, formatWeekRange, isoDow, todayInTz, weekMondayOf } from "@/lib/week";
import { Sheet } from "@/components/ui/Sheet";
import { CalendarIcon, CheckIcon } from "@/components/icons";

export function defaultSlot(mealType: string | null | undefined): Slot {
  const t = (mealType ?? "").toLowerCase();
  if (t === "breakfast") return "breakfast";
  if (t === "lunch") return "lunch";
  if (t === "snack" || t === "dessert") return "snack";
  return "dinner";
}

export function PlanThisButton({ recipeId, mealType, title, nudge = false, className = "" }: { recipeId: string; mealType: string | null | undefined; title: string; nudge?: boolean; className?: string }) {
  const [open, setOpen] = useState(nudge);
  const [done, setDone] = useState<{ label: string; day: string } | null>(null);
  const router = useRouter();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`btn btn-primary ${className}`}>
        <CalendarIcon size={18} /> Plan it
      </button>
      {done && (
        <p className="order-last col-span-full flex items-center justify-center gap-1.5 text-sm font-medium text-leaf" role="status">
          <CheckIcon size={16} /> On the plan for {done.label}.
          <Link href={`/plan?week=${weekMondayOf(done.day)}`} className="font-semibold text-brand underline underline-offset-2">
            See it
          </Link>
        </p>
      )}
      {open && (
        <PlanThisSheet
          recipeId={recipeId}
          title={title}
          initialSlot={defaultSlot(mealType)}
          nudge={nudge}
          onClose={() => setOpen(false)}
          onPlanned={(label, day) => {
            setDone({ label, day });
            setOpen(false);
            router.refresh(); // the page counts its meals, and says which ones go when it is deleted
          }}
        />
      )}
    </>
  );
}

export function PlanThisSheet({
  recipeId,
  title,
  initialSlot,
  nudge,
  onClose,
  onPlanned,
}: {
  recipeId: string;
  title: string;
  initialSlot: Slot;
  nudge?: boolean;
  onClose: () => void;
  /** e.g. ("Wed 24 dinner", "2026-12-24") */
  onPlanned: (label: string, day: string) => void;
}) {
  const today = todayInTz();
  const thisMonday = currentWeekMonday();
  const [weekOffset, setWeekOffset] = useState<0 | 1>(0);
  const monday = addDays(thisMonday, weekOffset * 7);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const [day, setDay] = useState<string>(today);
  const [slot, setSlot] = useState<Slot>(initialSlot);
  const [eaters, setEaters] = useState<Eaters>("both");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = `${formatDayLabel(day)} ${SLOT_LABEL[slot].toLowerCase()}`;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/plan/meals", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planned_for: day, slot, recipe_id: recipeId, eaters }),
      });
      if (res.status === 409) {
        setError("It is already on the plan for that meal.");
        setBusy(false);
        return;
      }
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setError(j.error ?? "Could not add it. Try again.");
        setBusy(false);
        return;
      }
      try {
        navigator.vibrate?.(10);
      } catch {}
      onPlanned(label, day);
    } catch {
      setError("No connection. Try again.");
      setBusy(false);
    }
  }

  return (
    <Sheet
      title={nudge ? `Put “${title}” on the plan?` : title}
      sub={nudge ? "It is in your recipes now." : undefined}
      onClose={onClose}
      footer={
        <>
          {error && <p className="mb-2 text-sm text-chilli">{error}</p>}
          <div className="flex gap-3">
            {nudge && (
              <button type="button" onClick={onClose} className="btn btn-quiet">
                Not now
              </button>
            )}
            <button type="button" onClick={save} disabled={busy} className="btn btn-primary flex-1">
              {busy ? "Adding" : `Add to ${label}`}
            </button>
          </div>
        </>
      }
    >
      <div className="flex rounded-2xl bg-well p-1">
        {([0, 1] as const).map((w) => (
          <button
            key={w}
            type="button"
            aria-pressed={weekOffset === w}
            onClick={() => {
              setWeekOffset(w);
              const d = addDays(thisMonday, w * 7 + isoDow(day));
              setDay(d < today ? today : d);
            }}
            className={`min-h-11 flex-1 rounded-xl text-sm ${weekOffset === w ? "bg-card font-semibold text-ink shadow-[0_1px_3px_rgb(42_36_18/0.18)]" : "font-medium text-muted"}`}
          >
            {w === 0 ? "This week" : "Next week"}
            <span className="block text-xs font-normal text-muted">{formatWeekRange(addDays(thisMonday, w * 7))}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1">
        {days.map((d) => {
          const on = d === day;
          return (
            <button
              key={d}
              type="button"
              disabled={d < today}
              aria-pressed={on}
              onClick={() => setDay(d)}
              className={`flex min-h-14 flex-col items-center justify-center rounded-xl text-xs transition-colors disabled:opacity-35 ${on ? "bg-brand text-white" : "bg-page text-muted"}`}
            >
              {DAY_SHORT[isoDow(d)]}
              <span className={`text-lg font-semibold leading-tight ${on ? "" : "text-ink"}`}>{Number(d.slice(8))}</span>
            </button>
          );
        })}
      </div>

      <h3 className="mb-2 mt-5 text-sm font-semibold text-ink">Meal</h3>
      <div className="grid grid-cols-4 gap-2">
        {SLOTS.map((s) => (
          <button key={s} type="button" onClick={() => setSlot(s)} data-on={slot === s} aria-pressed={slot === s} className="chip-toggle justify-center !px-1">
            {SLOT_LABEL[s]}
          </button>
        ))}
      </div>

      <h3 className="mb-2 mt-5 text-sm font-semibold text-ink">Who eats</h3>
      <div className="grid grid-cols-3 gap-2 pb-2">
        {EATERS.map((e) => (
          <button key={e} type="button" onClick={() => setEaters(e)} data-on={eaters === e} aria-pressed={eaters === e} className="chip-toggle justify-center">
            {EATERS_LABEL[e]}
          </button>
        ))}
      </div>
    </Sheet>
  );
}
