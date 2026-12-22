// Taking a recipe out of the app without losing what was eaten. planned_meals and cook_log
// both cascade from recipes, so before the row goes its meals are let go of: days already
// gone (and anything cooked) keep the dish's name as a one-off line, meals still to come
// leave the plan. The delete button and the nightly sync both end here.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlannedMeal } from "@/lib/plan/types";
import { weekMondayOf } from "@/lib/week";

type Dated = Pick<PlannedMeal, "id" | "planned_for" | "cooked_at" | "leftover_of">;

/** Which meals stay as a name: the day is over, it was cooked, or it shares a pot with one of those (its leftovers, or the meal they came from). */
export function splitMeals<T extends Dated>(meals: T[], today: string): { had: T[]; ahead: T[] } {
  const over = new Set(meals.filter((m) => m.planned_for < today || m.cooked_at).map((m) => m.id));
  for (const m of meals) if (m.leftover_of !== null && over.has(m.id)) over.add(m.leftover_of);
  const had = meals.filter((m) => over.has(m.id) || (m.leftover_of !== null && over.has(m.leftover_of)));
  return { had, ahead: meals.filter((m) => !had.includes(m)) };
}

/** Lets go of the meals, then drops the row. On an error everything is as it was. `weeks` need their shopping list rebuilt. */
export async function retireRecipe(supa: SupabaseClient, recipe: { id: string; title: string }, today: string): Promise<{ weeks: string[]; error: string | null }> {
  const planned = await supa.from("planned_meals").select("*").eq("recipe_id", recipe.id);
  if (planned.error) return { weeks: [], error: planned.error.message };
  const { ahead } = splitMeals((planned.data ?? []) as PlannedMeal[], today);

  if (ahead.length > 0) {
    // Not one that was ticked as cooked a moment ago: that one is history now, and is named below.
    const { error } = await supa.from("planned_meals").delete().in("id", ahead.map((m) => m.id)).is("cooked_at", null);
    if (error) return { weeks: [], error: error.message };
  }
  // Whatever still points at the recipe keeps its name, or it would go with the row.
  const named = await supa.from("planned_meals").update({ recipe_id: null, custom_text: recipe.title }).eq("recipe_id", recipe.id).select("id");
  const kept = ((named.data ?? []) as { id: number }[]).map((m) => m.id);
  const row = named.error ? null : await supa.from("recipes").delete().eq("id", recipe.id);
  const error = named.error ?? row?.error ?? null;
  if (!error) return { weeks: Array.from(new Set(ahead.map((m) => weekMondayOf(m.planned_for)))), error: null };

  if (kept.length > 0) await supa.from("planned_meals").update({ recipe_id: recipe.id, custom_text: null }).in("id", kept);
  const taken = ahead.filter((m) => !kept.includes(m.id));
  // week_of is the database's own column and cannot be written.
  if (taken.length > 0) await supa.from("planned_meals").insert(taken.map((m) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== "week_of"))));
  return { weeks: [], error: error.message };
}
