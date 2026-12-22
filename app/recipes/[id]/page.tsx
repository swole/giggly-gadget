import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecipeDetail } from "@/components/RecipeDetail";
import { forCook } from "@/lib/library/cook-view";
import { getPlanStats, getRecipePage } from "@/lib/library/queries";
import { NO_STATS } from "@/lib/library/status";
import { getPlannedMeal } from "@/lib/plan/queries";
import { isPlanner } from "@/lib/role";
import { getRole } from "@/lib/role.server";
import { serverNow } from "@/lib/week";

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ pm?: string | string[] }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { recipe } = await getRecipePage((await params).id);
  return { title: recipe?.title ?? "Recipe" };
}

export default async function RecipePage({ params, searchParams }: Params) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const pm = Number(sp.pm);
  const role = await getRole();
  const planner = isPlanner(role);
  const [{ recipe, ingredients }, stats, planned] = await Promise.all([
    getRecipePage(id),
    planner ? getPlanStats(id) : NO_STATS,
    Number.isInteger(pm) && pm > 0 ? getPlannedMeal(pm) : null,
  ]);
  if (!recipe) notFound();
  // Ratings and pins are the household's own notes; they do not travel to the cook's phone.
  const seen = planner ? recipe : forCook(recipe);
  return <RecipeDetail recipe={seen} ingredients={ingredients} stats={stats} meal={planned?.recipe_id === id ? planned : null} fetchedAt={serverNow()} />;
}
