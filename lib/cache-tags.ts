// The two things worth caching on the server, and how a write clears them.
// Route handlers call these after a successful write so the next read is fresh.
import { revalidateTag } from "next/cache";

export const RECIPES_TAG = "recipes";
export const PLAN_TAG = "plan";

/** A recipe changed: title, rating, pin, photo, ingredients, added or removed. */
export function bustRecipes() {
  revalidateTag(RECIPES_TAG, { expire: 0 });
}

/** planned_meals changed, so the times-planned counts did too. */
export function bustPlan() {
  revalidateTag(PLAN_TAG, { expire: 0 });
}
