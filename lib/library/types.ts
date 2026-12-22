import type { PlannerRecipe } from "@/lib/plan/types";
import type { PlanStats, RecipeStatus } from "./status";

/** A recipe as the library, the picker and the planner see it: the row, its plan history and what is in it. */
export type LibraryRecipe = PlannerRecipe & {
  difficulty: string | null;
  source_url: string | null;
  /** Ingredient names, for search. */
  ingredients: string[];
  stats: PlanStats;
  status: RecipeStatus;
};

export function minutesOf(r: { prep_min: number | null; cook_min: number | null }): number | null {
  const t = (r.prep_min ?? 0) + (r.cook_min ?? 0);
  return t > 0 ? t : null;
}
