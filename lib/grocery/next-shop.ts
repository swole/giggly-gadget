import type { SupabaseClient } from "@supabase/supabase-js";

/** From Friday on, the current week's list carries a pointer to next week's shop. */
export type NextShop = { week: string; meals: number; items: number } | null;

/** How far the list for `week` has come. null when either count could not be read. */
export async function countShop(supa: Pick<SupabaseClient, "from">, week: string): Promise<NextShop> {
  const [meals, items] = await Promise.all([
    supa.from("planned_meals").select("id", { count: "exact", head: true }).eq("week_of", week),
    supa.from("grocery_list").select("id", { count: "exact", head: true }).eq("week_of", week).eq("staple", false),
  ]);
  if (meals.error || items.error || meals.count === null || items.count === null) return null;
  return { week, meals: meals.count, items: items.count };
}
