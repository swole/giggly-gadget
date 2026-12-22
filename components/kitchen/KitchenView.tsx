"use client";

// Home for everyone: what to cook today, then tomorrow and what it needs tonight.
// Reads planned_meals live; "Mark cooked" writes back.

import Link from "next/link";
import { useMemo, useState } from "react";
import type { LunchLocationRow, PlannedMeal, TripRow } from "@/lib/plan/types";
import { SLOTS, SLOT_LABEL } from "@/lib/plan/types";
import { lunchAway, packNote } from "@/lib/plan/lunch";
import { kitchenTravelLine, leftoverSources, mealLabel, mealTravel, travelOnDay, travelPortionNote, travellersAt, type MealTravel } from "@/lib/plan/travel";
import { usePlannedMeals } from "@/lib/plan/usePlannedMeals";
import { portionNote } from "@/lib/portions";
import { addDays, formatDayLabel, formatDayLong, isoDow, weekMondayOf } from "@/lib/week";
import { isPlanner } from "@/lib/role";
import { useRole } from "@/components/role/RoleProvider";
import { PageHead } from "@/components/ui/PageHead";
import { useStale } from "@/components/ui/useStale";
import { Toast, useToast, type ToastMessage } from "@/components/ui/Toast";
import { EGG_WHITE, EmptyState, Yolk } from "@/components/ui/Yolk";
import { CalendarIcon, ChevronRightIcon, ClockIcon, PlayIcon, SuitcaseIcon } from "@/components/icons";
import { CookedEgg } from "./CookedEgg";
import { CookNote } from "./CookNote";
import { DishLine, DishThumb, dishFacts, recipeHref, type KitchenRecipe } from "./DishLine";
import { RatePrompt, type Unrated } from "./RatePrompt";
import { useMissingRecipes, useNewDay } from "./live";

/** From Friday: next week's shop, so an empty today can say something useful. */
export type ShopAhead = { week: string; meals: number; items: number } | null;

type Props = {
  today: string; // YYYY-MM-DD in SG
  /** Today and the six days after it. */
  initialMeals: PlannedMeal[];
  initialLunch: LunchLocationRow[];
  initialTrips: TripRow[];
  recipes: Record<string, KitchenRecipe>;
  /** Prep-ahead sentences per recipe (marinate, soak, thaw). */
  hintsByRecipe: Record<string, string[]>;
  shopAhead: ShopAhead;
  /** Eaten lately and never rated. Planners only. */
  unrated: Unrated[];
  fetchedAt: number;
};

export function KitchenView({ today, initialMeals, recipes, hintsByRecipe, shopAhead, initialLunch, initialTrips, unrated, fetchedAt }: Props) {
  const planner = isPlanner(useRole());
  const reader = planner ? "planner" : "cook";
  const range = useMemo(() => ({ from: today, to: addDays(today, 6) }), [today]);
  const { meals, lunch, trips, status, refetch } = usePlannedMeals(null, initialMeals, range, initialLunch, initialTrips);
  useStale(fetchedAt, () => void refetch());
  useNewDay(today);
  useMissingRecipes(meals, recipes);
  const { toast, show } = useToast();
  const withLeftovers = useMemo(() => leftoverSources(meals), [meals]);

  const travelOf = (m: PlannedMeal) => mealTravel(m, trips, withLeftovers.has(m.id));
  const recipeOf = (m: PlannedMeal) => (m.recipe_id ? recipes[m.recipe_id] : undefined);
  const packOn = (d: string) => packNote(lunchAway(lunch, d, travellersAt(trips, d, "lunch")));
  const tomorrow = addDays(today, 1);
  const todayMeals = meals.filter((m) => m.planned_for === today);
  const tomorrowMeals = meals.filter((m) => m.planned_for === tomorrow);
  // From Friday on, nudge the planners while next week is still empty (isoDow: Mon 0, Fri 4).
  const nextMonday = addDays(weekMondayOf(today), 7);
  const nextWeekEmpty = planner && isoDow(today) >= 4 && !meals.some((m) => m.planned_for >= nextMonday);
  const plating = !planner && todayMeals.some((m) => m.recipe_id !== null && travelOf(m).eaters === "both");

  return (
    <main>
      <PageHead title="Today" sub={status === "reconnecting" ? "Reconnecting" : formatDayLong(today)}>
        {todayMeals.length > 0 && <Eggs done={todayMeals.filter((m) => m.cooked_at).length} total={todayMeals.length} />}
      </PageHead>

      <div className="mx-auto max-w-3xl px-3 pt-1 sm:px-6">
        <Travel day={today} trips={trips} />
        {todayMeals.length === 0 ? (
          <EmptyToday
            planner={planner}
            sunday={isoDow(today) === 6}
            shop={isoDow(today) === 5 ? shopAhead : null}
            next={meals.find((m) => m.planned_for > today)?.planned_for ?? null}
          />
        ) : (
          <div className="space-y-4">
            {SLOTS.map((slot) => {
              const ms = todayMeals.filter((m) => m.slot === slot);
              if (ms.length === 0) return null;
              const pack = slot === "lunch" ? packOn(today) : null;
              return (
                <section key={slot} className="card px-4 pb-4 pt-3" aria-label={SLOT_LABEL[slot]}>
                  <h2 className="font-display text-xl text-ink">{SLOT_LABEL[slot]}</h2>
                  {pack && <p className="mt-0.5 text-[15px] font-semibold text-yolk-deep">{pack}</p>}
                  <div className="divide-y divide-line-soft">
                    {ms.map((m) => (
                      <TodayDish
                        key={m.id}
                        meal={m}
                        travel={travelOf(m)}
                        recipe={recipeOf(m)}
                        reader={reader}
                        say={show}
                        leftovers={meals.filter((x) => x.leftover_of === m.id).map((x) => mealLabel(x.planned_for, x.slot))}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
            {plating && <p className="px-2 text-sm leading-relaxed text-muted">{portionNote("both")}</p>}
          </div>
        )}

        {planner && (
          <div className="mt-4 space-y-4 empty:hidden">
            <RatePrompt dishes={unrated} fetchedAt={fetchedAt} />
            {nextWeekEmpty && (
              <Link href={`/plan?week=${nextMonday}`} className="card flex items-center gap-3 p-3 pr-4">
                <Yolk mood="wink" size={52} white={false} />
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold leading-tight text-ink">Next week is empty</span>
                  <span className="text-sm text-muted">Roll it, or copy this week across.</span>
                </span>
                <ChevronRightIcon size={20} className="text-brand" />
              </Link>
            )}
          </div>
        )}

        <section className="mt-8" aria-labelledby="tomorrow">
          <div className="mb-2.5 flex items-baseline justify-between px-1">
            <h2 id="tomorrow" className="font-display text-2xl text-ink">
              Tomorrow
            </h2>
            <span className="text-sm text-muted">{formatDayLong(tomorrow)}</span>
          </div>
          <Travel day={tomorrow} trips={trips} />
          {tomorrowMeals.length === 0 ? (
            <p className="px-1 text-[15px] text-muted">{isoDow(tomorrow) === 6 ? "Sunday is a rest day." : "Nothing planned yet."}</p>
          ) : (
            <div className="card divide-y divide-line-soft px-4">
              {SLOTS.map((slot) => {
                const ms = tomorrowMeals.filter((m) => m.slot === slot);
                if (ms.length === 0) return null;
                const pack = slot === "lunch" ? packOn(tomorrow) : null;
                return (
                  <div key={slot} className="py-3">
                    <h3 className="text-sm font-medium text-muted">{SLOT_LABEL[slot]}</h3>
                    <div className="mt-1.5 space-y-3">
                      {ms.map((m) => (
                        <DishLine key={m.id} meal={m} travel={travelOf(m)} recipe={recipeOf(m)} reader={reader}>
                          {m.recipe_id !== null && m.leftover_of === null && hintsByRecipe[m.recipe_id] && <Tonight hints={hintsByRecipe[m.recipe_id]} />}
                        </DishLine>
                      ))}
                    </div>
                    {pack && <p className="mt-2 text-[15px] font-semibold text-yolk-deep">{pack}</p>}
                  </div>
                );
              })}
            </div>
          )}
          <Link href={planner ? "/plan" : "/week"} className="btn btn-quiet mt-4 w-full">
            <CalendarIcon size={19} /> {planner ? "Plan the week" : "See the whole week"}
          </Link>
        </section>
      </div>
      <Toast toast={toast} onDone={() => show(null)} />
    </main>
  );
}

/** What tomorrow's dish needs the night before. */
function Tonight({ hints }: { hints: string[] }) {
  return (
    <div className="mt-1.5 flex gap-2 rounded-xl bg-brand-tint px-3 py-2 text-ink">
      <ClockIcon size={18} className="mt-px shrink-0 text-brand" />
      <div>
        <p className="text-[13px] font-semibold leading-tight text-brand">Do this tonight</p>
        {hints.map((h) => (
          <p key={h} className="mt-0.5 text-[15px] leading-snug">
            {h}
          </p>
        ))}
      </div>
    </div>
  );
}

/** Today as a pan of eggs: each dish cooked puts a yolk in one. */
function Eggs({ done, total }: { done: number; total: number }) {
  return (
    // A long row of eggs pushes the words onto the bare weave, so they go underneath.
    <div className={`flex ${total > 4 ? "flex-col items-start gap-1" : "items-center gap-3"}`} role="img" aria-label={`${done} of ${total} cooked today`}>
      <span className="flex -space-x-1">
        {Array.from({ length: Math.min(total, 7) }, (_, i) => (
          <svg key={i} width="34" height="34" viewBox="0 0 120 120" aria-hidden>
            <path
              d={EGG_WHITE}
              fill="#fff"
              fillOpacity={i < done ? 1 : 0.75}
            />
            {i < done && <circle cx="60" cy="59" r="28" fill="var(--color-egg)" className="animate-tick-in origin-center" />}
          </svg>
        ))}
      </span>
      <span className="text-[15px] font-semibold" aria-hidden>
        {done === total ? "All cooked. Well done." : done === 0 ? `${total} to cook` : `${done} of ${total} cooked`}
      </span>
    </div>
  );
}

/** Who is out of town on this day, in a sentence for the cook. Nothing when everyone is home. */
function Travel({ day, trips }: { day: string; trips: TripRow[] }) {
  return travelOnDay(trips, day).map((dt) => (
    <p key={dt.person} className="mb-3 flex items-start gap-2.5 rounded-2xl bg-yolk-tint px-4 py-3 text-[15px] text-ink" role="note">
      <SuitcaseIcon size={18} className="mt-0.5 shrink-0 text-yolk-deep" />
      {kitchenTravelLine(dt)}
    </p>
  ));
}

// An empty state that knows the calendar: shop day points at the list, a planned day ahead
// says so, and only a blank horizon asks anyone to plan.
function EmptyToday({ planner, sunday, shop, next }: { planner: boolean; sunday: boolean; shop: ShopAhead; next: string | null }) {
  if (shop && shop.meals > 0)
    return (
      <EmptyState mood="wow" title="Shop day.">
        {shop.items > 0 ? `${shop.items} ${shop.items === 1 ? "item" : "items"} to buy for next week’s ${shop.meals} dishes.` : `Next week has ${shop.meals} dishes. The list is on its way.`}
        <Link href={`/grocery?week=${shop.week}`} className="btn btn-primary mt-4">
          Open the shopping list
        </Link>
      </EmptyState>
    );
  return (
    <EmptyState mood="sleepy" title={sunday ? "Sunday. Rest day." : "Nothing to cook today."}>
      {next ? `${formatDayLabel(next)} is planned.` : planner ? "The days ahead are empty too." : "Johnny or Lydia will add the meals."}
      {planner && !next && (
        <Link href="/plan" className="btn btn-primary mt-4">
          Plan the week
        </Link>
      )}
    </EmptyState>
  );
}

const CHEERS = ["Nice one", "Lovely", "Smells good from here", "Another one down", "Chef’s kiss"];

function TodayDish({
  meal,
  travel,
  recipe,
  reader,
  leftovers,
  say,
}: {
  meal: PlannedMeal;
  travel: MealTravel;
  recipe: KitchenRecipe | undefined;
  reader: "cook" | "planner";
  /** "Fri 2 lunch" for each leftover sitting planned from this meal. */
  leftovers: string[];
  say: (t: ToastMessage) => void;
}) {
  const [cheer, setCheer] = useState<string | null>(null);
  const href = recipeHref(meal, travel);
  const facts = dishFacts(meal, travel);
  const title = (meal.recipe_id === null ? meal.custom_text : recipe?.title) ?? "Recipe";
  // The usual "3 parts, 2 parts" is said once under the day; here only what differs.
  const portion = travel.away.length > 0 || travel.eaters !== "both" ? travelPortionNote(travel, leftovers) : null;
  const words = (
    <>
      <span className={`block leading-tight text-ink ${href ? "text-lg font-semibold" : "text-base font-medium"}`}>{title}</span>
      {facts && <span className="mt-0.5 block text-sm text-muted">{facts}</span>}
    </>
  );
  return (
    <article className="relative py-3 last:pb-0">
      {cheer && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center" aria-hidden>
          <div className="animate-cheer flex items-center gap-2 rounded-2xl bg-ink py-2 pl-2 pr-4 text-lg font-semibold text-white shadow-lg">
            <Yolk mood="laugh" size={44} white={false} wobble="once" /> {cheer}
          </div>
        </div>
      )}
      <div className="flex items-center gap-3">
        {href ? (
          <Link href={href} tabIndex={-1} aria-hidden>
            <DishThumb meal={meal} recipe={recipe} px={84} className="w-21" />
          </Link>
        ) : null}
        <div className="min-w-0 flex-1">
          {href ? <Link href={href}>{words}</Link> : words}
          {meal.recipe_id !== null && !meal.cooked_at && meal.leftover_of === null && (
            <Link href={`/recipes/${meal.recipe_id}/cook?pm=${meal.id}&eaters=${travel.cook ?? meal.eaters}`} className="btn btn-yolk mt-2.5 max-[379px]:!px-3">
              <PlayIcon size={16} /> Start cooking
            </Link>
          )}
        </div>
        <CookedEgg
          recipeId={meal.recipe_id}
          plannedMealId={meal.id}
          cookedAt={meal.cooked_at}
          title={title}
          onChange={(cooked, undo) => {
            say({ text: cooked ? `${title} is cooked` : `${title} is not cooked yet`, actions: [{ label: "Undo", run: undo }] });
            if (!cooked) return;
            setCheer(CHEERS[Math.floor(Math.random() * CHEERS.length)]);
            window.setTimeout(() => setCheer(null), 2200);
          }}
        />
      </div>
      {meal.note && <CookNote text={meal.note} reader={reader} className="mt-3" />}
      {portion && <p className="mt-2 text-[15px] leading-snug text-body">{portion}</p>}
    </article>
  );
}
