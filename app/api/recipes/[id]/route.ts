import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { notionClient } from "@/lib/notion";
import { syncRecipePage } from "@/lib/notion-sync";
import { plannerGate } from "@/lib/role.server";
import { bustPlan, bustRecipes } from "@/lib/cache-tags";
import { scheduleGroceryRebuild } from "@/lib/grocery/auto-build";
import { expiringImage } from "@/lib/images";
import { giveBackCooks, giveBackMeals, letGoOfMeals, readUndo, weeksOf } from "@/lib/library/remove";
import { todayInTz } from "@/lib/week";

export const runtime = "nodejs";
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * DELETE /api/recipes/:id[?untried=1]  The Notion page goes to the trash (Notion keeps it 30
 * days) and the row leaves the app. Meals already had keep the dish's name; meals still to
 * come leave the plan. Answers { ok, undo }, and PUT takes `undo` back.
 * `untried=1` (the sorting deck, which shows no dates) refuses a dish that has been planned since it was dealt.
 */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = plannerGate(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const supa = supabaseAdmin();
  const row = await supa.from("recipes").select("id, title, last_made").eq("id", id).maybeSingle();
  if (row.error) return NextResponse.json({ error: row.error.message }, { status: 500 });
  // Gone already (a second tap, the other phone), and never any other Notion page than a recipe.
  if (!row.data) return NextResponse.json({ ok: true, already: true });
  const recipe = row.data as { id: string; title: string; last_made: string | null };

  if (req.nextUrl.searchParams.get("untried") === "1") {
    const [planned, cooked] = await Promise.all([
      supa.from("planned_meals").select("id").eq("recipe_id", id).limit(1),
      supa.from("cook_log").select("id").eq("recipe_id", id).limit(1),
    ]);
    const readErr = planned.error ?? cooked.error;
    if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 });
    if ((planned.data ?? []).length > 0 || (cooked.data ?? []).length > 0) {
      return NextResponse.json({ error: "It has been planned since. Delete it from its own page." }, { status: 409 });
    }
  }

  // The meals first: a sync that finds the page in the trash deletes the row, and they cascade.
  const { undo, error: mealsErr } = await letGoOfMeals(supa, recipe, todayInTz());
  if (!undo) return NextResponse.json({ error: mealsErr }, { status: 500 });
  // Then Notion: it is the source of truth, and a row dropped here alone would come back with the next sync.
  try {
    await notionClient().pages.update({ page_id: id, in_trash: true });
  } catch (e) {
    await giveBackMeals(supa, recipe, undo);
    return NextResponse.json({ error: `Notion refused: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
  }
  const { error } = await supa.from("recipes").delete().eq("id", id);
  if (error) {
    await notionClient().pages.update({ page_id: id, in_trash: false }).catch(() => {});
    await giveBackMeals(supa, recipe, undo);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  bustRecipes();
  bustPlan();
  if (undo.meals.length > 0) scheduleGroceryRebuild(...weeksOf(undo.meals));
  return NextResponse.json({ ok: true, undo });
}

/**
 * PUT /api/recipes/:id { image_url?, undo? }  Undo for the above: out of the Notion trash and
 * back into the app, with its meals. The photo and the history live only in the app's rows,
 * so the caller hands them back.
 */
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = plannerGate(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  const body = (await req.json().catch(() => ({}))) as { image_url?: unknown; undo?: unknown };
  const image = typeof body.image_url === "string" && /^https:\/\/\S{4,1000}$/.test(body.image_url) ? body.image_url : null;
  const undo = readUndo(body.undo);
  try {
    await notionClient().pages.update({ page_id: id, in_trash: false });
  } catch (e) {
    return NextResponse.json({ error: `Notion refused: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
  }
  const r = await syncRecipePage(id);
  if (!r.ok) return NextResponse.json(r, { status: 502 });

  const supa = supabaseAdmin();
  const back = await supa.from("recipes").select("id, title").eq("id", id).maybeSingle();
  if (back.error || !back.data) return NextResponse.json({ ok: false, error: back.error?.message ?? "It is back in Notion. The app picks it up at the next sync." }, { status: 502 });
  const patch = { ...(image && !expiringImage(image) ? { image_url: image } : {}), ...(undo.last_made ? { last_made: undo.last_made } : {}) };
  if (Object.keys(patch).length > 0) await supa.from("recipes").update(patch).eq("id", id);
  const lost = (await giveBackMeals(supa, back.data as { id: string; title: string }, undo)) ?? (await giveBackCooks(supa, id, undo.cooks));
  bustRecipes();
  bustPlan();
  if (undo.meals.length > 0) scheduleGroceryRebuild(...weeksOf(undo.meals));
  if (lost) return NextResponse.json({ ok: false, error: `The recipe is back, but its meals are not: ${lost}` }, { status: 500 });
  return NextResponse.json({ ok: true });
}
