import { NO_STATS } from "./status";
import type { LibraryRecipe } from "./types";

type Opinions = { rating: number | null; want_to_try: boolean | null; source: string | null; last_made: string | null; tags: string[] | null };

/**
 * A recipe with the household's opinions taken out: what Shallaine's phone gets, on every
 * page that carries a recipe. Ratings, pins, who picked it (the Lydia tag says that too)
 * and when it was last eaten stay with the planners.
 */
export function forCook<T extends Opinions>(r: T): T {
  return { ...r, rating: null, want_to_try: false, source: null, last_made: null, tags: r.tags?.filter((t) => t !== "Lydia") ?? null };
}

export function cookView(r: LibraryRecipe): LibraryRecipe {
  return { ...forCook(r), stats: NO_STATS, status: "tried" };
}
