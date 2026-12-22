"use client";

import { useEffect, useRef, useState } from "react";
import { EGG_WHITE } from "@/components/ui/Yolk";

/**
 * "Cooked?" for a planned meal: an empty egg that gets its yolk when tapped; tap again to
 * take it back. Posts to /api/cook-log, which logs the cook, bumps recipes.last_made (SG
 * date) and stamps planned_meals.cooked_at / cooked_by. Realtime carries it to every phone.
 */
export function CookedEgg({
  recipeId,
  plannedMealId,
  cookedAt,
  title,
  onChange,
}: {
  /** null for one-off lines: only the planned meal's cooked stamp applies. */
  recipeId: string | null;
  plannedMealId: number;
  cookedAt: string | null;
  title: string;
  /** Fired after this phone saved it, with the way back. */
  onChange?: (cooked: boolean, undo: () => void) => void;
}) {
  // What was tapped here, shown until the save lands or the server says otherwise.
  const [tapped, setTapped] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seen = useRef(cookedAt);
  const saving = useRef(false);
  const cooked = tapped ?? !!cookedAt;

  useEffect(() => {
    if (seen.current === cookedAt) return;
    seen.current = cookedAt;
    setError(null);
    // the live row has caught up with the tap
    setTapped(null);
  }, [cookedAt]);

  async function save(next: boolean) {
    // A second tap while the first is on its way would send "cooked" and "not cooked" together.
    if (saving.current) return;
    saving.current = true;
    const before = seen.current;
    setTapped(next);
    setError(null);
    try {
      navigator.vibrate?.(12);
    } catch {}
    let failed: string | null = null;
    try {
      const res = await fetch("/api/cook-log", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...(recipeId ? { recipe_id: recipeId } : {}), planned_meal_id: plannedMealId, ...(next ? {} : { undo: true }) }),
      });
      if (!res.ok) failed = ((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That did not save. Tap again.";
    } catch {
      failed = "No connection. Tap again.";
    }
    saving.current = false;
    if (failed) {
      // The live row moved meanwhile: it was saved and only the reply got lost.
      if (seen.current !== before) return setTapped(null);
      setTapped(!next);
      setError(failed);
    } else onChange?.(next, () => void save(!next));
  }

  return (
    <span className="flex w-16 shrink-0 flex-col items-center text-center">
      <button onClick={() => void save(!cooked)} aria-pressed={cooked} aria-label={`${title}: cooked`} className="flex h-14 w-14 items-center justify-center rounded-2xl transition-transform active:scale-90">
        <svg width="50" height="50" viewBox="-6 -6 132 132" aria-hidden className={cooked ? "giggle" : ""}>
          <path d={EGG_WHITE} fill={cooked ? "#fff" : "var(--color-page)"} stroke={cooked ? "var(--color-line)" : "var(--color-rim)"} strokeWidth={cooked ? 5 : 6} strokeDasharray={cooked ? undefined : "14 9"} strokeLinecap="round" />
          {cooked && (
            <g>
              <circle cx="60" cy="59" r="29" fill="var(--color-egg)" />
              <path d="m47 60 9 9 18-20" stroke="var(--color-ink)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </g>
          )}
        </svg>
      </button>
      <span className={`-mt-0.5 text-[13px] font-medium ${cooked ? "text-leaf" : "text-muted"}`}>{cooked ? "Cooked" : "Cooked?"}</span>
      {error && <span className="mt-1 text-xs text-chilli">{error}</span>}
    </span>
  );
}
