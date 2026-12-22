import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { todayInTz } from "@/lib/week";
import { roleFromRequest } from "@/lib/role.server";
import { labelFor } from "@/lib/role";
import { bustPlan, bustRecipes } from "@/lib/cache-tags";

export const runtime = "nodejs";

type Body = {
  recipe_id: string;
  planned_meal_id?: number | null;
  cooked_by?: string | null;
  servings?: number | null;
  rating?: number | null;
  notes?: string | null;
  /** true = un-mark: remove this meal's cook, clear the planned meal, recompute last_made */
  undo?: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: NextRequest) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const plannedMealId = Number.isInteger(body.planned_meal_id) ? Number(body.planned_meal_id) : null;
  // One-off plan items ("White rice") have no recipe: only the planned meal's cooked
  // stamp applies — no cook_log row, no last_made.
  if (!body.recipe_id || !UUID.test(body.recipe_id)) {
    if (!plannedMealId) return NextResponse.json({ error: "missing recipe_id" }, { status: 400 });
    const supa = supabaseAdmin();
    const cookedBy = body.cooked_by ?? labelFor(roleFromRequest(req));
    const patch = body.undo
      ? { cooked_at: null, cooked_by: null }
      : { cooked_at: new Date().toISOString(), cooked_by: cookedBy };
    const { error } = await supa.from("planned_meals").update(patch).eq("id", plannedMealId).is("recipe_id", null);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, undone: !!body.undo });
  }
  const supa = supabaseAdmin();

  const found = plannedMealId ? await supa.from("planned_meals").select("id, cooked_at").eq("id", plannedMealId).maybeSingle() : null;
  if (found?.error) return NextResponse.json({ error: found.error.message }, { status: 500 }); // guessing here logs a cook twice
  const meal = (found?.data ?? null) as { id: number; cooked_at: string | null } | null;

  if (body.undo) {
    // 1. drop this meal's cook. cook_log has no planned-meal column, so it is the first one
    //    logged from the moment the meal was stamped (less a little for two clocks). A meal
    //    that is not cooked has none, and an older cook of the dish must not go in its place.
    if (plannedMealId && !meal?.cooked_at) return NextResponse.json({ ok: true, undone: true, already: true });
    let q = supa.from("cook_log").select("id").eq("recipe_id", body.recipe_id);
    if (meal?.cooked_at) q = q.gte("cooked_at", new Date(Date.parse(meal.cooked_at) - 60_000).toISOString());
    const { data: own } = await q.order("cooked_at", { ascending: !!meal }).limit(1).maybeSingle();
    if (own?.id) await supa.from("cook_log").delete().eq("id", own.id);
    // 2. clear the planned meal
    if (plannedMealId) {
      const { error } = await supa.from("planned_meals").update({ cooked_at: null, cooked_by: null }).eq("id", plannedMealId);
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
    // 3. last_made = the previous cook, if any
    const { data: prev } = await supa
      .from("cook_log")
      .select("cooked_at")
      .eq("recipe_id", body.recipe_id)
      .order("cooked_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const lastMade = prev?.cooked_at ? todayInTz(undefined, new Date(prev.cooked_at as string)) : null;
    await supa.from("recipes").update({ last_made: lastMade }).eq("id", body.recipe_id);
    bustPlan();
    bustRecipes();
    return NextResponse.json({ ok: true, undone: true, last_made: lastMade });
  }

  // Who cooked: explicit body wins, else the device's role cookie.
  const cookedBy = body.cooked_by ?? labelFor(roleFromRequest(req));
  const now = new Date();
  const today = todayInTz(undefined, now); // SG calendar date, never the UTC one

  // Stamp the planned meal first, and only if nobody has: whoever stamps it logs the cook,
  // so two phones or two taps make one row.
  if (meal) {
    const { data: stamped, error } = await supa
      .from("planned_meals")
      .update({ cooked_at: now.toISOString(), cooked_by: cookedBy })
      .eq("id", meal.id)
      .is("cooked_at", null)
      .select("id");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if ((stamped ?? []).length === 0) return NextResponse.json({ ok: true, already: true });
  }

  const { data, error } = await supa
    .from("cook_log")
    .insert({
      recipe_id: body.recipe_id,
      cooked_by: cookedBy,
      cooked_at: now.toISOString(),
      servings: body.servings ?? null,
      rating: body.rating ?? null,
      notes: body.notes ?? null,
    })
    .select()
    .single();
  if (error) {
    if (meal) await supa.from("planned_meals").update({ cooked_at: null, cooked_by: null }).eq("id", meal.id);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  await supa.from("recipes").update({ last_made: today }).eq("id", body.recipe_id);

  bustPlan();
  bustRecipes();
  return NextResponse.json({ ok: true, log: data, last_made: today });
}
