import Link from "next/link";
import type { ReactNode } from "react";
import type { PlannedMeal } from "@/lib/plan/types";
import type { MealTravel } from "@/lib/plan/travel";
import { EATERS_LABEL } from "@/lib/portions";
import type { RecipeStatus } from "@/lib/library/status";
import { Plate } from "@/components/ui/Plate";
import { CheckIcon, NoteIcon } from "@/components/icons";
import { CookNote } from "./CookNote";

/** What a kitchen screen needs to know about a recipe. Status and rating only travel to the planners. */
export type KitchenRecipe = { id: string; title: string; image_url: string | null; status?: RecipeStatus; rating?: number | null };

export const recipeHref = (m: PlannedMeal, t: MealTravel) => (m.recipe_id === null ? null : `/recipes/${m.recipe_id}?eaters=${t.cook ?? m.eaters}&pm=${m.id}`);

/** "Johnny only", "Nobody home", "Leftovers". Nothing for an ordinary meal for two. */
export function dishFacts(m: PlannedMeal, t: MealTravel): string {
  return [m.leftover_of !== null ? "Leftovers" : null, t.eaters === null ? "Nobody home" : t.eaters !== "both" ? EATERS_LABEL[t.eaters] : null].filter(Boolean).join(", ");
}

export function DishThumb({ meal, recipe, px, className }: { meal: PlannedMeal; recipe: KitchenRecipe | undefined; px: number; className: string }) {
  if (meal.recipe_id === null)
    return (
      <span className={`flex aspect-square shrink-0 items-center justify-center rounded-full bg-well text-muted ${className}`}>
        <NoteIcon size={Math.round(px * 0.4)} />
      </span>
    );
  return <Plate src={recipe?.image_url} px={px} className={`shrink-0 ${className}`} />;
}

/** One planned dish on a list, with every word written for the cook under it. */
export function DishLine({ meal, travel, recipe, reader, children }: { meal: PlannedMeal; travel: MealTravel; recipe: KitchenRecipe | undefined; reader: "cook" | "planner"; children?: ReactNode }) {
  const href = recipeHref(meal, travel);
  const facts = dishFacts(meal, travel);
  const title = meal.recipe_id === null ? meal.custom_text : (recipe?.title ?? "Recipe");
  const face = (
    <>
      <DishThumb meal={meal} recipe={recipe} px={52} className="w-13" />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold leading-tight text-ink">{title}</span>
        {facts && <span className="mt-0.5 block text-sm text-muted">{facts}</span>}
        {meal.cooked_at && (
          <span className="mt-0.5 flex items-center gap-1 text-sm font-medium text-leaf">
            <CheckIcon size={15} /> Cooked
          </span>
        )}
      </span>
    </>
  );
  return (
    <div>
      {href ? (
        <Link href={href} className="flex min-h-14 items-center gap-3">
          {face}
        </Link>
      ) : (
        <div className="flex min-h-14 items-center gap-3">{face}</div>
      )}
      {meal.note && <CookNote text={meal.note} reader={reader} className="mt-1.5" />}
      {children}
    </div>
  );
}
