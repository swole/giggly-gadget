"use client";

import Link from "next/link";
import { ViewTransition, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Recipe, ParsedIngredientRow } from "@/lib/recipes";
import { totalMinutes, extractMethodSteps } from "@/lib/recipes";
import type { PlannedMeal } from "@/lib/plan/types";
import type { ScaleMode } from "@/lib/scale";
import { scaleFactor } from "@/lib/scale";
import { renderInlineMd } from "@/lib/markdown";
import { extractIngredientTips } from "@/lib/recipe-tips";
import { eatersFactor, parseEaters } from "@/lib/portions";
import { isPlanner } from "@/lib/role";
import { detectVideo } from "@/lib/extract/video";
import { statusOf, timesLabel, type PlanStats } from "@/lib/library/status";
import { spokenDay, todayInTz } from "@/lib/week";
import { useRole } from "@/components/role/RoleProvider";
import { PlanThisButton } from "@/components/plan/PlanThisSheet";
import { canGoBack } from "@/lib/nav/back";
import { useFact } from "@/components/library/facts";
import { DeleteRecipe } from "@/components/library/DeleteRecipe";
import { PinButton } from "@/components/library/PinButton";
import { CookNote } from "@/components/kitchen/CookNote";
import { LeafEdge } from "@/components/ui/PageHead";
import { Plate } from "@/components/ui/Plate";
import { ChevronLeftIcon, ChevronRightIcon, LinkIcon, PlayIcon, SkilletIcon } from "@/components/icons";
import { ScaleControl } from "./ScaleControl";
import { IngredientLine } from "./IngredientLine";
import { AddToGroceryButton } from "./AddToGroceryButton";
import { RatingStars } from "./RatingStars";

type Props = {
  recipe: Recipe;
  ingredients: ParsedIngredientRow[];
  stats: PlanStats;
  /** The planned meal this was opened from. */
  meal: PlannedMeal | null;
  /** serverNow() of the page. */
  fetchedAt: number;
};

export function RecipeDetail({ recipe, ingredients, stats, meal, fetchedAt }: Props) {
  const search = useSearchParams();
  const router = useRouter();
  const role = useRole();
  const curator = isPlanner(role); // rating, pin and history are the planners' business
  const justCreated = search.get("new") === "1";
  // Arriving from the planner or kitchen: ?eaters=johnny&pm=<planned_meal_id>
  const eatersParam = parseEaters(search.get("eaters"));

  const [mode, setMode] = useState<ScaleMode>(() => ({ kind: "eaters", eaters: eatersParam ?? meal?.eaters ?? "both" }));
  const factor = scaleFactor(recipe.servings, mode);
  // Household mode splits by ingredient category; the other modes scale every line alike.
  const lineFactor = (ing: ParsedIngredientRow) => (mode.kind === "eaters" ? eatersFactor(mode.eaters, ing.category) : factor);

  const steps = useMemo(() => extractMethodSteps(recipe.instructions_md), [recipe.instructions_md]);
  // Buying and seasoning tips written beside the ingredients.
  const tips = useMemo(() => extractIngredientTips(recipe.instructions_md), [recipe.instructions_md]);
  const fact = useFact(recipe.id, fetchedAt);
  const rating = fact?.rating === undefined ? recipe.rating : fact.rating;
  const status = statusOf({ rating, last_made: recipe.last_made }, stats);
  const video = recipe.source_url ? detectVideo(recipe.source_url) : null;
  const total = totalMinutes(recipe);
  const meta = [total ? `${total} min` : null, recipe.difficulty, recipe.cuisine === "Other" ? null : recipe.cuisine].filter(Boolean).join(", ");

  const home = meal ? "/" : "/recipes";
  function back() {
    // Return to the very list, search and scroll position this came from; a shared link has none.
    if (canGoBack()) router.back();
    else router.push(home);
  }
  /** As back, but never leaves the deleted page one Back away. */
  function gone() {
    if (canGoBack()) router.back();
    else router.replace(home);
  }

  // Cook mode opens on the amounts chosen here.
  const cookQuery = new URLSearchParams({ ...(meal ? { pm: String(meal.id) } : {}), ...(mode.kind === "servings" ? { servings: String(mode.target) } : mode.kind === "eaters" ? { eaters: mode.eaters } : {}) }).toString();

  const plate = (
    <ViewTransition name={`dish-${recipe.id}`} share="dish" default="none">
      <Plate src={recipe.image_url} status={curator ? status : undefined} px={240} eager />
    </ViewTransition>
  );

  return (
    <main className="pb-10">
      <header className="weave relative h-[calc(13rem+env(safe-area-inset-top))] pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <div className="relative z-10 mx-auto flex max-w-3xl items-center justify-between px-4 sm:px-6">
          <button onClick={back} className="icon-btn btn-weave" aria-label="Back">
            <ChevronLeftIcon size={24} />
          </button>
          <div className="flex items-center gap-2">
            {curator && <DeleteRecipe id={recipe.id} title={recipe.title} stats={stats} onGone={gone} />}
            <PinButton id={recipe.id} title={recipe.title} initial={recipe.want_to_try} fetchedAt={fetchedAt} variant="button" className="btn-sm !min-h-11" />
          </div>
        </div>
        <LeafEdge />
      </header>

      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="relative z-10 mx-auto -mt-[9.75rem] w-60">
          {video && recipe.source_url ? (
            // The photo is the video's own thumbnail, so it is also the play button.
            <a href={recipe.source_url} target="_blank" rel="noopener noreferrer" className="group block rounded-full" aria-label={`Watch the video for ${recipe.title}`}>
              {plate}
              <span className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-yolk pl-0.5 text-ink shadow-[0_4px_14px_rgb(42_36_18/0.4)] transition-transform group-hover:scale-105 group-active:scale-95">
                <PlayIcon size={30} />
              </span>
            </a>
          ) : (
            plate
          )}
        </div>

        <h1 className="font-display mt-5 text-balance text-center text-[2rem] leading-[1.08] text-ink sm:text-4xl">{recipe.title}</h1>
        {meta && <p className="mt-2 text-center text-[15px] text-muted">{meta}</p>}
        {curator && <History stats={stats} status={status} />}
        {meal?.note && <CookNote text={meal.note} reader={curator ? "planner" : "cook"} className="mx-auto mt-4 max-w-md" />}

        <div className={`mx-auto mt-5 grid max-w-md gap-3 ${curator ? "grid-cols-2" : ""}`}>
          <Link href={`/recipes/${recipe.id}/cook?${cookQuery}`} className="btn btn-yolk !min-h-[3.25rem] !text-base">
            <SkilletIcon size={20} /> Start cooking
          </Link>
          {curator && <PlanThisButton recipeId={recipe.id} mealType={recipe.meal_type} title={recipe.title} nudge={justCreated} className="!min-h-[3.25rem] !text-base" />}
        </div>

        <section className="mt-9">
          <h2 className="font-display text-2xl text-ink">Ingredients</h2>
          <div className="mt-3">
            <ScaleControl baseServings={recipe.servings} mode={mode} onChange={setMode} />
          </div>
          <ul className="card mt-3 divide-y divide-line-soft px-4">
            {ingredients.map((ing) => (
              <IngredientLine key={ing.line_index} ing={ing} scale={lineFactor(ing)} />
            ))}
          </ul>
          {tips.length > 0 && (
            <ul className="mt-3 space-y-2 rounded-2xl bg-yolk-tint px-4 py-3">
              {tips.map((t, i) => (
                <li key={i} className="flex gap-2.5 text-[15px] leading-snug text-ink">
                  <span aria-hidden className="shrink-0">{t.icon ?? "•"}</span>
                  <span>{t.text}</span>
                </li>
              ))}
            </ul>
          )}
          <AddToGroceryButton recipeId={recipe.id} scaleFactor={factor} eaters={mode.kind === "eaters" ? mode.eaters : undefined} />
        </section>

        {steps.length > 0 && (
          <section className="mt-9">
            <h2 className="font-display text-2xl text-ink">Method</h2>
            <ol className="mt-3 space-y-5">
              {steps.map((step, i) => (
                <li key={i} className="flex gap-4">
                  <span className="font-display w-7 shrink-0 text-right text-2xl leading-none text-brand">{i + 1}</span>
                  <span className="max-w-[62ch] whitespace-pre-wrap text-[17px] leading-relaxed text-body">{renderInlineMd(step)}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* The moment to judge a dish is after the method. */}
        {curator && (
          <section className="card mt-9 px-5 py-4">
            <h2 className="text-base font-semibold text-ink">{rating ? "Your rating" : "How was it?"}</h2>
            <RatingStars recipeId={recipe.id} initial={recipe.rating} fetchedAt={fetchedAt} />
          </section>
        )}

        {recipe.source_url && <SourceLink url={recipe.source_url} platform={video?.platform ?? null} />}
      </div>
    </main>
  );
}

/** "Planned 7 times, last on Friday 12 Dec". The one place the count is spelled out. */
function History({ stats, status }: { stats: PlanStats; status: "new" | "tried" | "goto" }) {
  const today = todayInTz();
  const day = (d: string) => spokenDay(d, today);
  const times = timesLabel(stats.times);
  const bits =
    status === "new"
      ? stats.next
        ? `First time ${day(stats.next)}`
        : "Never tried"
      : [times ?? "Tried", stats.next ? `next ${day(stats.next)}` : stats.last ? `last ${day(stats.last)}` : null].filter(Boolean).join(", ");
  const look = status === "new" ? "bg-brand-tint text-brand-deep" : status === "goto" ? "bg-yolk-tint text-ink" : "bg-well text-ink";
  return (
    <p className="mt-3 text-center">
      <span className={`inline-block rounded-xl px-3 py-1.5 text-sm font-semibold ${look}`}>{bits}</span>
    </p>
  );
}

const PLATFORM: Record<string, string> = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook" };

function SourceLink({ url, platform }: { url: string; platform: string | null }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="card mt-4 flex items-center gap-4 px-5 py-4 transition-transform active:scale-[0.99]">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-white">
        {platform ? <PlayIcon size={20} /> : <LinkIcon size={20} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold text-ink">Learn how to make it</span>
        <span className="block truncate text-sm text-muted">{platform ? `The video on ${PLATFORM[platform] ?? platform}` : `The recipe at ${hostnameOf(url)}`}</span>
      </span>
      <ChevronRightIcon size={20} className="text-brand" />
    </a>
  );
}

function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
