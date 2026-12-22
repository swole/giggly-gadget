// Server-side per-recipe facts the planner and kitchen render: protein class (for the
// weekly floors/caps), the J/L protein grams note, and prep-ahead hints.
import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/server";
import { RECIPES_TAG } from "@/lib/cache-tags";
import { classifyProtein, type ProteinClass } from "./constraints";
import { prepHints, proteinSplit } from "./hints";

export type RecipeAnalysis = {
  classByRecipe: Record<string, ProteinClass[]>;
  proteinByRecipe: Record<string, { j: number; l: number }>;
  hintsByRecipe: Record<string, string[]>;
};

type IngLite = { recipe_id: string; name: string | null; raw: string };

// Supabase/PostgREST caps a single select at 1,000 rows; ingredients_parsed has ~2,300.
// Page through it or the later recipes silently lose their ingredients (and classify wrong).
async function allIngredients(supa: ReturnType<typeof supabaseAdmin>, ids: string[] | null): Promise<IngLite[]> {
  const out: IngLite[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    let q = supa.from("ingredients_parsed").select("recipe_id, name, raw").order("id").range(from, from + page - 1);
    if (ids) q = q.in("recipe_id", ids);
    const { data, error } = await q;
    if (error) throw error;
    const rows = (data ?? []) as IngLite[];
    out.push(...rows);
    if (rows.length < page) break;
  }
  return out;
}

// Reads every recipe body and ~2,000 ingredient rows, and only changes when a recipe does,
// so it lives in the data cache until lib/cache-tags.ts clears it.
const analyseAll = unstable_cache(() => analyseUncached(supabaseAdmin(), null), ["recipe-analysis-v1"], {
  tags: [RECIPES_TAG],
  revalidate: 900,
});

/** Analyse a set of recipes (or all when ids is null). */
export async function analyseRecipes(ids: string[] | null): Promise<RecipeAnalysis> {
  const all = await analyseAll();
  if (ids === null) return all;
  const pick = <T,>(from: Record<string, T>) => Object.fromEntries(ids.filter((id) => id in from).map((id) => [id, from[id]]));
  return { classByRecipe: pick(all.classByRecipe), proteinByRecipe: pick(all.proteinByRecipe), hintsByRecipe: pick(all.hintsByRecipe) };
}

async function analyseUncached(supa: ReturnType<typeof supabaseAdmin>, ids: string[] | null): Promise<RecipeAnalysis> {
  let rq = supa.from("recipes").select("id, title, instructions_md");
  if (ids) rq = rq.in("id", ids);
  const [{ data: recipes, error }, ings] = await Promise.all([rq, allIngredients(supa, ids)]);
  if (error) throw error; // or an empty answer would sit in the cache

  const namesBy = new Map<string, string[]>();
  const rawsBy = new Map<string, string[]>();
  for (const i of ings) {
    if (i.name) (namesBy.get(i.recipe_id) ?? namesBy.set(i.recipe_id, []).get(i.recipe_id)!).push(i.name);
    (rawsBy.get(i.recipe_id) ?? rawsBy.set(i.recipe_id, []).get(i.recipe_id)!).push(i.raw);
  }

  const classByRecipe: Record<string, ProteinClass[]> = {};
  const proteinByRecipe: Record<string, { j: number; l: number }> = {};
  const hintsByRecipe: Record<string, string[]> = {};
  for (const r of (recipes ?? []) as { id: string; title: string; instructions_md: string | null }[]) {
    classByRecipe[r.id] = Array.from(classifyProtein(r.title, namesBy.get(r.id) ?? []));
    const p = proteinSplit(r.instructions_md);
    if (p) proteinByRecipe[r.id] = p;
    const h = prepHints(r.instructions_md, rawsBy.get(r.id) ?? []);
    if (h.length) hintsByRecipe[r.id] = h;
  }
  return { classByRecipe, proteinByRecipe, hintsByRecipe };
}
