"use client";

// The week as the cook needs it: what, for whom, and every note in full. No planning
// controls, ratings or counts. Planners open the same page to see exactly what she sees.

import Link from "next/link";
import { useMemo, useState } from "react";
import type { LunchLocationRow, PlannedMeal, TripRow } from "@/lib/plan/types";
import { SLOTS, SLOT_LABEL } from "@/lib/plan/types";
import { lunchAway, packNote } from "@/lib/plan/lunch";
import { kitchenTravelLine, leftoverSources, mealTravel, travelOnDay, travellersAt } from "@/lib/plan/travel";
import { usePlannedMeals } from "@/lib/plan/usePlannedMeals";
import { addDays, formatDayLong, formatWeekRange, isoDow, weekDates, weekMondayOf } from "@/lib/week";
import { isPlanner, ROLE_LABEL } from "@/lib/role";
import { useRole } from "@/components/role/RoleProvider";
import { PageHead } from "@/components/ui/PageHead";
import { useStale } from "@/components/ui/useStale";
import { EmptyState } from "@/components/ui/Yolk";
import { ChevronLeftIcon, ChevronRightIcon, EyeIcon, SuitcaseIcon } from "@/components/icons";
import { DishLine, type KitchenRecipe } from "./DishLine";
import { useMissingRecipes, useNewDay } from "./live";

export function WeekView({
  weekOf,
  today,
  initialMeals,
  initialLunch,
  initialTrips,
  recipes,
  fetchedAt,
}: {
  weekOf: string;
  today: string;
  initialMeals: PlannedMeal[];
  initialLunch: LunchLocationRow[];
  initialTrips: TripRow[];
  recipes: Record<string, KitchenRecipe>;
  fetchedAt: number;
}) {
  const planner = isPlanner(useRole());
  const { meals, lunch, trips, status, refetch } = usePlannedMeals(weekOf, initialMeals, undefined, initialLunch, initialTrips);
  useStale(fetchedAt, () => void refetch());
  useNewDay(today);
  useMissingRecipes(meals, recipes);
  const withLeftovers = useMemo(() => leftoverSources(meals), [meals]);
  const [showPast, setShowPast] = useState(false);

  const thisMonday = weekMondayOf(today);
  const days = weekDates(weekOf);
  const past = showPast || weekOf !== thisMonday ? 0 : days.filter((d) => d < today && meals.some((m) => m.planned_for === d)).length;
  const visible = days.filter((d) => (past === 0 || d >= today) && (meals.some((m) => m.planned_for === d) || (d >= today && isoDow(d) !== 6) || d === today));
  const notes = meals.filter((m) => m.note && m.planned_for >= today).length;
  const title = weekOf === thisMonday ? "This week" : weekOf === addDays(thisMonday, 7) ? "Next week" : weekOf === addDays(thisMonday, -7) ? "Last week" : "The week";

  return (
    <main>
      <PageHead title={title} sub={status === "reconnecting" ? "Reconnecting" : notes > 0 ? `${notes} ${notes === 1 ? "note" : "notes"} to read, in yellow.` : "What to cook, day by day."}>
        <div className="flex items-center justify-between rounded-[var(--radius-btn)] bg-white/16">
          <Link href={`/week?week=${addDays(weekOf, -7)}`} className="icon-btn hover:bg-white/15" aria-label="Week before">
            <ChevronLeftIcon size={22} />
          </Link>
          <span className="text-[15px] font-semibold tabular-nums">{formatWeekRange(weekOf)}</span>
          <Link href={`/week?week=${addDays(weekOf, 7)}`} className="icon-btn hover:bg-white/15" aria-label="Week after">
            <ChevronRightIcon size={22} />
          </Link>
        </div>
      </PageHead>

      <div className="mx-auto max-w-3xl space-y-4 px-3 pt-1 sm:px-6">
        {planner && (
          <div className="flex items-center gap-3 rounded-2xl bg-brand-tint py-2 pl-4 pr-2 text-[15px] leading-snug text-brand-deep">
            <EyeIcon size={20} className="shrink-0" />
            <span className="flex-1">This is the page {ROLE_LABEL.helper} sees.</span>
            <Link href={`/plan?week=${weekOf}`} className="btn btn-quiet">
              Back to the plan
            </Link>
          </div>
        )}
        {past > 0 && (
          <button onClick={() => setShowPast(true)} className="btn btn-ghost w-full">
            Show earlier this week
          </button>
        )}
        {meals.length === 0 ? (
          <EmptyState title="Nothing planned yet.">{planner ? "Dishes show here as soon as they are on the plan." : "Johnny or Lydia will add the meals."}</EmptyState>
        ) : (
          visible.map((d) => {
            const day = meals.filter((m) => m.planned_for === d);
            const pack = packNote(lunchAway(lunch, d, travellersAt(trips, d, "lunch")));
            return (
              <section key={d} className="card overflow-hidden" aria-label={formatDayLong(d)}>
                <div className={`flex min-h-12 items-center gap-2 px-4 ${d === today ? "bg-yolk" : ""}`}>
                  <h2 className="font-display text-xl text-ink">{formatDayLong(d)}</h2>
                  {d === today && <span className="ml-auto text-sm font-semibold text-ink">Today</span>}
                </div>
                {travelOnDay(trips, d).map((dt) => (
                  <p key={dt.person} className="flex items-start gap-2 bg-yolk-tint px-4 py-2.5 text-[15px] text-ink">
                    <SuitcaseIcon size={18} className="mt-0.5 shrink-0 text-yolk-deep" />
                    {kitchenTravelLine(dt)}
                  </p>
                ))}
                {day.length === 0 && <p className="border-t border-line-soft px-4 py-3 text-[15px] text-muted">{isoDow(d) === 6 ? "Rest day." : "Nothing planned."}</p>}
                {SLOTS.map((slot) => {
                  const ms = day.filter((m) => m.slot === slot);
                  if (ms.length === 0) return null;
                  return (
                    <div key={slot} className="border-t border-line-soft px-4 pb-3.5 pt-2.5">
                      <h3 className="text-sm font-medium text-muted">{SLOT_LABEL[slot]}</h3>
                      <div className="mt-1.5 space-y-3">
                        {ms.map((m) => (
                          <DishLine key={m.id} meal={m} travel={mealTravel(m, trips, withLeftovers.has(m.id))} recipe={m.recipe_id ? recipes[m.recipe_id] : undefined} reader={planner ? "planner" : "cook"} />
                        ))}
                      </div>
                      {slot === "lunch" && pack && <p className="mt-2 text-[15px] font-semibold text-yolk-deep">{pack}</p>}
                    </div>
                  );
                })}
              </section>
            );
          })
        )}
      </div>
    </main>
  );
}
