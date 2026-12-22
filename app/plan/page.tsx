import { redirect } from "next/navigation";
import { WeekPlanner } from "@/components/plan/WeekPlanner";
import { getLunchLocationsBetween, getPlannedMealsForWeek, getTripsOverlapping, lunchLocationsReady, tripsReady } from "@/lib/plan/queries";
import { listLibrary } from "@/lib/library/queries";
import { cookView } from "@/lib/library/cook-view";
import { isPlanner } from "@/lib/role";
import { getRole } from "@/lib/role.server";
import { analyseRecipes } from "@/lib/plan/analysis";
import { addDays, currentWeekMonday, isoDow, isValidYmd, serverNow, todayInTz, weekMondayOf } from "@/lib/week";

export const dynamic = "force-dynamic";

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string; as?: string }>;
}) {
  const { week, as } = await searchParams;
  // Shallaine's version of the week is its own page: old links and bookmarks land there.
  const role = await getRole();
  if (role === "helper") redirect(isValidYmd(week) ? `/week?week=${week}` : "/week");
  // A link sent to her opens in a browser where nobody has been picked yet, and says who it is for.
  if (!role && as === "helper") redirect(isValidYmd(week) ? `/week?week=${week}&as=helper` : "/week?as=helper");
  // Planning happens on weekends for the week ahead: from Friday (isoDow ≥ 4, Mon=0)
  // the default week pivots forward, same rule as the grocery page's shop banner.
  // An explicit ?week always wins.
  const today = todayInTz();
  const weekOf = isValidYmd(week) ? weekMondayOf(week) : isoDow(today) >= 4 ? addDays(currentWeekMonday(), 7) : currentWeekMonday();
  const [meals, recipes, analysis, lunch, lunchReady, trips, travelReady] = await Promise.all([
    getPlannedMealsForWeek(weekOf),
    listLibrary(today),
    analyseRecipes(null), // all recipes: the picker can add any of them, chips must know them all
    getLunchLocationsBetween(weekOf, addDays(weekOf, 6)),
    lunchLocationsReady(),
    getTripsOverlapping(weekOf, addDays(weekOf, 6)),
    tripsReady(),
  ]);
  return (
    <WeekPlanner
      key={weekOf}
      weekOf={weekOf}
      today={today}
      initialMeals={meals}
      initialLunch={lunch}
      lunchReady={lunchReady}
      initialTrips={trips}
      tripsReady={travelReady}
      recipes={isPlanner(role) ? recipes : recipes.map(cookView)} // nobody picked yet: the picker is on top
      classByRecipe={analysis.classByRecipe}
      proteinByRecipe={analysis.proteinByRecipe}
      fetchedAt={serverNow()}
    />
  );
}
