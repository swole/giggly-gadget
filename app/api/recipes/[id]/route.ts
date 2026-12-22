import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { notionClient } from "@/lib/notion";
import { syncRecipePage } from "@/lib/notion-sync";
import { plannerGate } from "@/lib/role.server";
import { bustPlan, bustRecipes } from "@/lib/cache-tags";
import { scheduleGroceryRebuild } from "@/lib/grocery/auto-build";
import { expiringImage } from "@/lib/images";
import { retireRecipe } from "@/lib/library/remove";
import { planStats, type PlanEntry } from "@/lib/library/status";
import { todayInTz } from "@/lib/week";

export const runtime = "nodejs";
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Short enough that a Notion that hangs still leaves time to ask what became of the request. */
const NOTION_MS = 15_000;
const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * DELETE /api/recipes/:id?ahead=N | ?untried=1  The Notion page goes to the trash (Notion
 * keeps it 30 days) and the row leaves the app. Meals already had keep the dish's name;
 * meals still to come leave the plan.
 * Refused when more is at stake than the person was told: `ahead` is how many coming meals
 * the sheet named (the refusal says how many there are now), `untried=1` (the sorting deck)
 * is a dish shown as never planned.
 */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = plannerGate(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const supa = supabaseAdmin();
  const row = await supa.from("recipes").select("id, title").eq("id", id).maybeSingle();
  if (row.error) return NextResponse.json({ error: row.error.message }, { status: 500 });
  // Gone already (a second try, the other phone), and never any other Notion page than a recipe.
  if (!row.data) return NextResponse.json({ ok: true, already: true });
  const recipe = row.data as { id: string; title: string };

  const today = todayInTz();
  const [planned, cooked] = await Promise.all([
    supa.from("planned_meals").select("recipe_id, planned_for, leftover_of, cooked_at").eq("recipe_id", id),
    supa.from("cook_log").select("id").eq("recipe_id", id).limit(1),
  ]);
  const readErr = planned.error ?? cooked.error;
  if (readErr) return NextResponse.json({ error: readErr.message }, { status: 500 });
  const meals = (planned.data ?? []) as PlanEntry[];
  if (req.nextUrl.searchParams.get("untried") === "1") {
    if (meals.length > 0 || (cooked.data ?? []).length > 0) return NextResponse.json({ error: "It has been planned since. Delete it from its own page." }, { status: 409 });
  } else {
    const s = planStats(meals, today)[id];
    const told = Number(req.nextUrl.searchParams.get("ahead") ?? 0) || 0;
    const ahead = s ? s.times - s.eaten : 0;
    if (s?.next && ahead > told) return NextResponse.json({ error: "It has been planned since you opened this page. Check what goes with it, then delete it.", ahead, next: s.next }, { status: 409 });
  }

  // Notion first: it is the source of truth, and if this stops halfway the next sync finds
  // the page in the trash and finishes the same way (lib/notion-sync.ts).
  const notion = notionClient(NOTION_MS);
  try {
    await notion.pages.update({ page_id: id, in_trash: true });
  } catch (e) {
    // In the trash already (by hand, or the same delete sent twice), or done with the answer lost.
    const page = await notion.pages.retrieve({ page_id: id }).catch(() => null);
    if (!page || !("in_trash" in page) || !page.in_trash) return NextResponse.json({ error: `Notion refused: ${why(e)}` }, { status: 502 });
  }
  const { weeks, error } = await retireRecipe(supa, recipe, today);
  if (error) {
    await notion.pages.update({ page_id: id, in_trash: false }).catch(() => {});
    return NextResponse.json({ error }, { status: 500 });
  }
  bustRecipes();
  bustPlan();
  scheduleGroceryRebuild(...weeks);
  return NextResponse.json({ ok: true });
}

/**
 * PUT /api/recipes/:id { image_url? }  Undo for the sorting deck: out of the Notion trash and
 * back into the app. The photo lives only in the app's row, so the caller hands it back.
 */
export async function PUT(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = plannerGate(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  const body = (await req.json().catch(() => ({}))) as { image_url?: unknown };
  const image = typeof body.image_url === "string" && /^https:\/\/\S{4,1000}$/.test(body.image_url) ? body.image_url : null;
  try {
    await notionClient().pages.update({ page_id: id, in_trash: false });
  } catch (e) {
    return NextResponse.json({ error: `Notion refused: ${why(e)}` }, { status: 502 });
  }
  const r = await syncRecipePage(id);
  const photo = r.ok && image && !expiringImage(image) ? await supabaseAdmin().from("recipes").update({ image_url: image }).eq("id", id) : null;
  bustRecipes();
  if (photo?.error) return NextResponse.json({ error: `The recipe is back without its photo: ${photo.error.message}` }, { status: 500 });
  return NextResponse.json(r, { status: r.ok ? 200 : 502 });
}
