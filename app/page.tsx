import { KitchenView, type ShopAhead } from "@/components/kitchen/KitchenView";
import type { KitchenRecipe } from "@/components/kitchen/DishLine";
import type { Unrated } from "@/components/kitchen/RatePrompt";
import { getLunchLocationsBetween, getPlannedMealsBetween, getTripsOverlapping } from "@/lib/plan/queries";
import { analyseRecipes } from "@/lib/plan/analysis";
import { listLibrary } from "@/lib/library/queries";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRole } from "@/lib/role.server";
import { isPlanner } from "@/lib/role";
import { addDays, currentWeekMonday, isoDow, serverNow, todayInTz } from "@/lib/week";

export const dynamic = "force-dynamic";

/** Shallaine shops on Saturday for the coming week, so from Friday an empty today can point at the list. */
async function nextShop(today: string): Promise<ShopAhead> {
  if (isoDow(today) < 4) return null;
  const week = addDays(currentWeekMonday(), 7);
  const supa = supabaseAdmin();
  const [{ count: meals }, { count: items }] = await Promise.all([
    supa.from("planned_meals").select("id", { count: "exact", head: true }).eq("week_of", week),
    supa.from("grocery_list").select("id", { count: "exact", head: true }).eq("week_of", week).eq("staple", false),
  ]);
  return { week, meals: meals ?? 0, items: items ?? 0 };
}

// Home is the Kitchen for everyone. What to cook today is what every role checks most.
export default async function Home() {
  const today = todayInTz();
  const until = addDays(today, 6);
  const [role, meals, library, analysis, lunch, trips, shopAhead] = await Promise.all([
    getRole(),
    getPlannedMealsBetween(today, until),
    listLibrary(today),
    analyseRecipes(null),
    getLunchLocationsBetween(today, until),
    getTripsOverlapping(today, until),
    nextShop(today),
  ]);
  const wanted = new Set(meals.map((m) => m.recipe_id));
  const recipes: Record<string, KitchenRecipe> = {};
  const hintsByRecipe: Record<string, string[]> = {};
  for (const r of library) {
    if (!wanted.has(r.id)) continue;
    recipes[r.id] = { id: r.id, title: r.title, image_url: r.image_url };
    if (analysis.hintsByRecipe[r.id]) hintsByRecipe[r.id] = analysis.hintsByRecipe[r.id];
  }
  const since = addDays(today, -7);
  const unrated: Unrated[] = isPlanner(role)
    ? library
        .filter((r) => r.rating === null && r.stats.last !== null && r.stats.last >= since)
        .map((r) => ({ id: r.id, title: r.title, image_url: r.image_url, last: r.stats.last! }))
        .sort((a, b) => b.last.localeCompare(a.last))
        .slice(0, 5)
    : [];

  return (
    <KitchenView
      today={today}
      initialMeals={meals}
      initialLunch={lunch}
      initialTrips={trips}
      recipes={recipes}
      hintsByRecipe={hintsByRecipe}
      shopAhead={shopAhead}
      unrated={unrated}
      fetchedAt={serverNow()}
    />
  );
}
