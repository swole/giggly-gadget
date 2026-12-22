import { WeekView } from "@/components/kitchen/WeekView";
import type { KitchenRecipe } from "@/components/kitchen/DishLine";
import { getLunchLocationsBetween, getPlannedMealsForWeek, getTripsOverlapping } from "@/lib/plan/queries";
import { listLibrary } from "@/lib/library/queries";
import { addDays, currentWeekMonday, isoDow, isValidYmd, serverNow, todayInTz, weekMondayOf } from "@/lib/week";

export const dynamic = "force-dynamic";

/** Shallaine's week. The planner's share link and "See her view" both open this page. */
export default async function WeekPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  const today = todayInTz();
  const thisWeek = currentWeekMonday();
  // On Sunday the week is over; what she needs is the next one, once there is something in it.
  const next = addDays(thisWeek, 7);
  const ahead = !isValidYmd(week) && isoDow(today) === 6 && (await getPlannedMealsForWeek(next)).length > 0;
  const weekOf = isValidYmd(week) ? weekMondayOf(week) : ahead ? next : thisWeek;
  const [meals, library, lunch, trips] = await Promise.all([
    getPlannedMealsForWeek(weekOf),
    listLibrary(today),
    getLunchLocationsBetween(weekOf, addDays(weekOf, 6)),
    getTripsOverlapping(weekOf, addDays(weekOf, 6)),
  ]);
  const wanted = new Set(meals.map((m) => m.recipe_id));
  const recipes: Record<string, KitchenRecipe> = {};
  for (const r of library) if (wanted.has(r.id)) recipes[r.id] = { id: r.id, title: r.title, image_url: r.image_url };
  return <WeekView key={weekOf} weekOf={weekOf} today={today} initialMeals={meals} initialLunch={lunch} initialTrips={trips} recipes={recipes} fetchedAt={serverNow()} />;
}
