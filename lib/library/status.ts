// Where a recipe stands with the household, derived from the plan history.
// Pure and tested. Nothing here is stored: the plan is the record, so a meal moved,
// removed or added changes the answer the next time it is read.
//
//   new    never eaten: no plan entry whose day has come, no cook, no rating
//   tried  eaten at least once
//   goto   liked: rated 4 or more, or planned three times without a rating saying otherwise

export type RecipeStatus = "new" | "tried" | "goto";

/** One planned_meals row, as much of it as counting needs. */
export type PlanEntry = {
  recipe_id: string | null;
  planned_for: string; // YYYY-MM-DD
  leftover_of: number | null;
  cooked_at: string | null;
};

export type PlanStats = {
  /** Times on the meal plan, this week's upcoming meals included. Leftovers do not count. */
  times: number;
  /** Of those, the ones whose day has come. */
  eaten: number;
  /** Latest day it was eaten. */
  last: string | null;
  /** Next day it is planned for, today included while it is uncooked. */
  next: string | null;
};

export const NO_STATS: PlanStats = { times: 0, eaten: 0, last: null, next: null };

export const GOTO_RATING = 4;
export const GOTO_TIMES = 3;

/** Count the plan per recipe. A day counts as eaten once it is over, or as soon as the meal is marked cooked. */
export function planStats(entries: PlanEntry[], today: string): Record<string, PlanStats> {
  const out: Record<string, PlanStats> = {};
  for (const e of entries) {
    if (!e.recipe_id || e.leftover_of !== null) continue;
    const s = (out[e.recipe_id] ??= { ...NO_STATS });
    s.times++;
    if (e.planned_for < today || e.cooked_at) {
      s.eaten++;
      if (!s.last || e.planned_for > s.last) s.last = e.planned_for;
    } else if (!s.next || e.planned_for < s.next) {
      s.next = e.planned_for;
    }
  }
  return out;
}

export function statusOf(r: { rating: number | null; last_made?: string | null }, s: PlanStats): RecipeStatus {
  if (r.rating !== null) return r.rating >= GOTO_RATING ? "goto" : "tried";
  if (s.eaten >= GOTO_TIMES) return "goto";
  return s.eaten > 0 || r.last_made ? "tried" : "new";
}

/** "Never tried", "Go-to", "Tried". */
export const STATUS_LABEL: Record<RecipeStatus, string> = {
  new: "Never tried",
  tried: "Tried",
  goto: "Go-to",
};

/** "Planned once", "Planned 7 times"; null when it has never been on the plan. */
export function timesLabel(times: number): string | null {
  if (times <= 0) return null;
  if (times === 1) return "Planned once";
  if (times === 2) return "Planned twice";
  return `Planned ${times} times`;
}
