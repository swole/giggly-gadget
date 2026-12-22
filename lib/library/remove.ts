// Deleting a recipe without losing what was eaten. planned_meals and cook_log both cascade
// from recipes, so before the row goes its meals are let go of: days already gone (and
// anything cooked) keep the dish's name as a one-off line, meals still to come leave the
// plan. What was changed comes back as an UndoRemove, which the phone hands over on Undo.
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseEaters } from "@/lib/portions";
import { parseSlot, type PlannedMeal } from "@/lib/plan/types";
import { isValidYmd, weekMondayOf } from "@/lib/week";

type Cook = { id: number; cooked_by: string | null; cooked_at: string; servings: number | null; rating: number | null; notes: string | null };
type Meal = Omit<PlannedMeal, "recipe_id" | "custom_text" | "week_of">;

export type UndoRemove = {
  /** planned_meals rows that now carry the dish's name. */
  kept: number[];
  /** Rows taken off the plan. */
  meals: Meal[];
  cooks: Cook[];
  last_made: string | null;
};

/** Which meals stay as a name: the day is over, it was cooked, or it is the leftovers of one of those. */
export function splitMeals<T extends Pick<PlannedMeal, "id" | "planned_for" | "cooked_at" | "leftover_of">>(meals: T[], today: string): { had: T[]; ahead: T[] } {
  const over = new Set(meals.filter((m) => m.planned_for < today || m.cooked_at).map((m) => m.id));
  const had = meals.filter((m) => over.has(m.id) || (m.leftover_of !== null && over.has(m.leftover_of)));
  return { had, ahead: meals.filter((m) => !had.includes(m)) };
}

const mealOf = (m: Meal): Meal => ({
  id: m.id,
  planned_for: m.planned_for,
  slot: m.slot,
  eaters: m.eaters,
  position: m.position,
  note: m.note ?? null,
  planned_servings: m.planned_servings ?? null,
  added_by: m.added_by ?? null,
  added_at: m.added_at,
  cooked_at: null,
  cooked_by: null,
  leftover_of: m.leftover_of ?? null,
});
const cookOf = (c: Cook): Cook => ({ id: c.id, cooked_by: c.cooked_by ?? null, cooked_at: c.cooked_at, servings: c.servings ?? null, rating: c.rating ?? null, notes: c.notes ?? null });

export async function letGoOfMeals(supa: SupabaseClient, recipe: { id: string; title: string; last_made: string | null }, today: string): Promise<{ undo: UndoRemove; error: null } | { undo: null; error: string }> {
  const [planned, cooked] = await Promise.all([
    supa.from("planned_meals").select("*").eq("recipe_id", recipe.id),
    supa.from("cook_log").select("*").eq("recipe_id", recipe.id),
  ]);
  const readErr = planned.error ?? cooked.error;
  if (readErr) return { undo: null, error: readErr.message };
  const { had, ahead } = splitMeals((planned.data ?? []) as PlannedMeal[], today);
  const undo: UndoRemove = { kept: had.map((m) => m.id), meals: ahead.map(mealOf), cooks: ((cooked.data ?? []) as Cook[]).map(cookOf), last_made: recipe.last_made };
  if (had.length > 0) {
    const { error } = await supa.from("planned_meals").update({ recipe_id: null, custom_text: recipe.title }).in("id", undo.kept);
    if (error) return { undo: null, error: error.message };
  }
  if (ahead.length > 0) {
    const { error } = await supa.from("planned_meals").delete().in("id", ahead.map((m) => m.id));
    if (error) {
      await giveBackMeals(supa, recipe, { ...undo, meals: [] });
      return { undo: null, error: error.message };
    }
  }
  return { undo, error: null };
}

/** The reverse, for a recipe that is (again) in the app. Safe to run twice. */
export async function giveBackMeals(supa: SupabaseClient, recipe: { id: string; title: string }, undo: Pick<UndoRemove, "kept" | "meals">): Promise<string | null> {
  if (undo.kept.length > 0) {
    // Only lines still carrying the name: one edited or removed since is left alone.
    const { error } = await supa.from("planned_meals").update({ recipe_id: recipe.id, custom_text: null }).in("id", undo.kept).is("recipe_id", null).eq("custom_text", recipe.title);
    if (error) return error.message;
  }
  if (undo.meals.length > 0) {
    const { error } = await supa.from("planned_meals").insert(undo.meals.map((m) => ({ ...m, recipe_id: recipe.id })));
    if (error && error.code !== "23505") return error.message;
  }
  return null;
}

/** cook_log went with the row itself, so it only needs giving back once the row has been away. */
export async function giveBackCooks(supa: SupabaseClient, id: string, cooks: Cook[]): Promise<string | null> {
  if (cooks.length === 0) return null;
  const { error } = await supa.from("cook_log").insert(cooks.map((c) => ({ ...c, recipe_id: id })));
  return error && error.code !== "23505" ? error.message : null;
}

export const weeksOf = (meals: { planned_for: string }[]) => Array.from(new Set(meals.map((m) => weekMondayOf(m.planned_for))));

const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
const isTime = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));

/** What a phone sent back. Anything malformed is dropped, and unknown fields never reach the database. */
export function readUndo(v: unknown): UndoRemove {
  const u = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof UndoRemove, unknown>>;
  const list = (x: unknown) => (Array.isArray(x) ? x.slice(0, 1000) : []);
  return {
    kept: list(u.kept).filter(isId),
    meals: list(u.meals).filter((m) => m && isId(m.id) && typeof m.planned_for === "string" && isValidYmd(m.planned_for) && parseSlot(m.slot) && parseEaters(m.eaters) && isTime(m.added_at)).map(mealOf),
    cooks: list(u.cooks).filter((c) => c && isId(c.id) && isTime(c.cooked_at)).map(cookOf),
    last_made: typeof u.last_made === "string" && isValidYmd(u.last_made) ? u.last_made : null,
  };
}
