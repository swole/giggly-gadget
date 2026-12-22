import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { notionClient } from "@/lib/notion";
import { syncRecipePage } from "@/lib/notion-sync";
import { plannerGate } from "@/lib/role.server";
import { bustRecipes } from "@/lib/cache-tags";

export const runtime = "nodejs";
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * DELETE /api/recipes/:id  "Not for us": the Notion page goes to the trash (Notion keeps it
 * 30 days) and the row leaves the app. Refused for anything that has ever been on the plan,
 * because planned_meals cascades and the history with it.
 */
export async function DELETE(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = plannerGate(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });

  const supa = supabaseAdmin();
  const { count, error: planErr } = await supa
    .from("planned_meals")
    .select("id", { count: "exact" })
    .eq("recipe_id", id)
    .limit(1);
  if (planErr) return NextResponse.json({ error: planErr.message }, { status: 500 });
  if ((count ?? 0) > 0) {
    return NextResponse.json({ error: "It has been on the plan, so it stays for the record. Rate it low and it stops being suggested." }, { status: 409 });
  }

  // Notion first: it is the source of truth, and a row dropped here alone would come back with the next sync.
  try {
    await notionClient().pages.update({ page_id: id, in_trash: true });
  } catch (e) {
    return NextResponse.json({ error: `Notion refused: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
  }
  const { error } = await supa.from("recipes").delete().eq("id", id);
  bustRecipes();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/**
 * PUT /api/recipes/:id { image_url? }  Undo for the above: out of the Notion trash and back
 * into the app. The photo lives only in the app's row, so the caller hands it back.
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
    return NextResponse.json({ error: `Notion refused: ${e instanceof Error ? e.message : String(e)}` }, { status: 502 });
  }
  const r = await syncRecipePage(id);
  if (r.ok && image) await supabaseAdmin().from("recipes").update({ image_url: image }).eq("id", id);
  bustRecipes();
  return NextResponse.json(r, { status: r.ok ? 200 : 502 });
}
