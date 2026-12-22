import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { extractMethodSteps } from "@/lib/recipes";
import { forCook } from "@/lib/library/cook-view";
import { getRecipePage } from "@/lib/library/queries";
import { getPlannedMeal } from "@/lib/plan/queries";
import { EATERS_LABEL, eatersFactor, parseEaters } from "@/lib/portions";
import { getRole } from "@/lib/role.server";
import { isPlanner } from "@/lib/role";
import { serverNow } from "@/lib/week";
import { CookMode } from "@/components/CookMode";

type Query = Record<string, string | string[] | undefined>;
type Params = { params: Promise<{ id: string }>; searchParams: Promise<Query> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { recipe } = await getRecipePage((await params).id);
  return { title: recipe ? `Cooking ${recipe.title}` : "Recipe" };
}

/** ?pm=<planned meal>&eaters=<who> or ?servings=<n>: the amounts arrive in cook mode already scaled. */
export default async function CookModePage({ params, searchParams }: Params) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : null);
  const pm = Number(one("pm"));
  const [{ recipe, ingredients }, planned, role] = await Promise.all([getRecipePage(id), Number.isInteger(pm) && pm > 0 ? getPlannedMeal(pm) : null, getRole()]);
  if (!recipe) notFound();
  const meal = planned?.recipe_id === id ? planned : null;

  const servings = Math.min(40, Math.max(0, Math.round(Number(one("servings")) || 0)));
  const eaters = parseEaters(one("eaters")) ?? meal?.eaters ?? "both";
  const factor = (category: string | null) => (servings > 0 ? servings / (recipe.servings ?? 2) : eatersFactor(eaters, category));
  const scaled = ingredients.map((i) => {
    const f = factor(i.category);
    return f === 1 || !i.scalable ? i : { ...i, qty_min: i.qty_min === null ? null : i.qty_min * f, qty_max: i.qty_max === null ? null : i.qty_max * f };
  });
  const scaledFor = servings > 0 ? (servings === recipe.servings ? null : `${servings} ${servings === 1 ? "serving" : "servings"}`) : eaters === "both" ? null : EATERS_LABEL[eaters];

  return (
    <CookMode
      recipe={isPlanner(role) ? recipe : forCook(recipe)}
      steps={extractMethodSteps(recipe.instructions_md)}
      ingredients={scaled}
      scaledFor={scaledFor}
      plannedMealId={meal?.id ?? null}
      note={meal?.note ?? null}
      fetchedAt={serverNow()}
    />
  );
}
