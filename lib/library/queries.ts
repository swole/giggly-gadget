// Server-side reads behind the library. The recipe rows, their ingredient names and the
// plan history change a few times a day at most, so both sit in the Next data cache and
// are cleared by tag on write (lib/cache-tags.ts). Status and counts are worked out per
// request, because "today" is part of the answer.
import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/server";
import { PLAN_TAG, RECIPES_TAG } from "@/lib/cache-tags";
import type { PlannerRecipe } from "@/lib/plan/types";
import { getRecipe, getRecipeIngredients } from "@/lib/recipes";
import { todayInTz } from "@/lib/week";
import { NO_STATS, planStats, statusOf, type PlanEntry, type PlanStats } from "./status";
import type { LibraryRecipe } from "./types";

const COLS =
  "id, title, image_url, cuisine, meal_type, tags, prep_min, cook_min, servings, last_made, want_to_try, source, rating, difficulty, source_url";

type Row = PlannerRecipe & { difficulty: string | null; source_url: string | null };
type Page = { data: unknown[] | null; error: unknown };

// PostgREST returns 1,000 rows at most per select.
async function pages<T>(run: (from: number, to: number) => PromiseLike<Page>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await run(from, from + 999);
    if (error) throw error;
    out.push(...((data ?? []) as T[]));
    if ((data ?? []).length < 1000) return out;
  }
}

const recipeRows = unstable_cache(
  async (): Promise<(Row & { ingredients: string[] })[]> => {
    const supa = supabaseAdmin();
    const [rows, ings] = await Promise.all([
      pages<Row>((a, b) => supa.from("recipes").select(COLS).order("title").order("id").range(a, b)),
      pages<{ recipe_id: string; name: string | null }>((a, b) =>
        supa.from("ingredients_parsed").select("recipe_id, name").order("id").range(a, b),
      ),
    ]);
    const names = new Map<string, Set<string>>();
    for (const i of ings) {
      const n = i.name?.trim().toLowerCase();
      if (n) (names.get(i.recipe_id) ?? names.set(i.recipe_id, new Set()).get(i.recipe_id)!).add(n);
    }
    return rows.map((r) => ({ ...r, ingredients: Array.from(names.get(r.id) ?? []) }));
  },
  ["library-recipes-v1"],
  { tags: [RECIPES_TAG], revalidate: 900 },
);

const planEntries = unstable_cache(
  async (): Promise<PlanEntry[]> => {
    const supa = supabaseAdmin();
    return pages<PlanEntry>((a, b) =>
      supa
        .from("planned_meals")
        .select("recipe_id, planned_for, leftover_of, cooked_at")
        .not("recipe_id", "is", null)
        .order("id")
        .range(a, b),
    );
  },
  ["library-plan-entries-v1"],
  { tags: [PLAN_TAG], revalidate: 300 },
);

/** Every recipe with its status and plan count, A to Z. */
export async function listLibrary(today: string = todayInTz()): Promise<LibraryRecipe[]> {
  const [rows, entries] = await Promise.all([recipeRows(), planEntries()]);
  const stats = planStats(entries, today);
  return rows.map((r) => {
    const s = stats[r.id] ?? NO_STATS;
    return { ...r, stats: s, status: statusOf(r, s) };
  });
}

/** One recipe with its ingredients, for its own page and for cook mode. */
export async function getRecipePage(id: string) {
  // A mistyped or cut-off link is a missing recipe, and Postgres would throw on it.
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return { recipe: null, ingredients: [] };
  return unstable_cache(async () => ({ recipe: await getRecipe(id), ingredients: await getRecipeIngredients(id) }), ["recipe-page-v1", id], {
    tags: [RECIPES_TAG],
    revalidate: 900,
  })();
}

/** Plan history of one recipe, for its own page. */
export async function getPlanStats(id: string, today: string = todayInTz()): Promise<PlanStats> {
  const entries = await planEntries();
  return planStats(entries.filter((e) => e.recipe_id === id), today)[id] ?? NO_STATS;
}

/** The same recipe with the household's opinions taken out: what Shallaine's phone gets. */
export function cookView(r: LibraryRecipe): LibraryRecipe {
  return { ...r, rating: null, want_to_try: false, source: null, stats: NO_STATS, status: "tried" };
}
