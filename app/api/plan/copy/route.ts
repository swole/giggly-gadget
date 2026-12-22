import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/server";
import { addDays, isValidYmd, todayInTz, weekMondayOf } from "@/lib/week";
import { copyRows } from "@/lib/plan/copy";
import { roleFromRequest } from "@/lib/role.server";
import { labelFor } from "@/lib/role";
import { scheduleGroceryRebuild } from "@/lib/grocery/auto-build";
import { plannerGate } from "@/lib/role.server";

export const runtime = "nodejs";

type Body = { from_week?: string; to_week?: string; mode?: "fill_empty" | "replace" };

/** POST /api/plan/copy { from_week, to_week, mode? } → { copied, skipped, removed }. Shifts meals by whole weeks.
 *  Days already gone in the target week keep their record of what was eaten. */
export async function POST(req: NextRequest) {
  const denied = plannerGate(req);
  if (denied) return denied;
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  if (!isValidYmd(body.from_week) || !isValidYmd(body.to_week)) {
    return NextResponse.json({ error: "from_week and to_week required" }, { status: 400 });
  }
  const from = weekMondayOf(body.from_week);
  const to = weekMondayOf(body.to_week);
  if (from === to) return NextResponse.json({ error: "same week" }, { status: 400 });
  const shiftDays = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
  const mode = body.mode === "replace" ? "replace" : "fill_empty";
  const addedBy = labelFor(roleFromRequest(req));

  const today = todayInTz();
  const start = to > today ? to : today;

  const supa = supabaseAdmin();
  const { data: src } = await supa
    .from("planned_meals")
    .select("planned_for, slot, recipe_id, custom_text, eaters, position, note")
    .gte("planned_for", from)
    .lte("planned_for", addDays(from, 6))
    .is("leftover_of", null);

  let removed = 0;
  if (mode === "replace") {
    const { data: del } = await supa
      .from("planned_meals")
      .delete()
      .gte("planned_for", start)
      .lte("planned_for", addDays(to, 6))
      .select("id");
    removed = del?.length ?? 0;
  }
  const { data: existing } = await supa
    .from("planned_meals")
    .select("planned_for, slot, recipe_id, custom_text")
    .gte("planned_for", to)
    .lte("planned_for", addDays(to, 6));
  const open = (r: { planned_for: string }) => addDays(r.planned_for, shiftDays) >= start;
  const { rows, skipped } = copyRows((src ?? []).filter(open), existing ?? [], shiftDays, mode);
  let copied = 0;
  if (rows.length > 0) {
    const { data: ins, error } = await supa.from("planned_meals").insert(rows.map((r) => ({ ...r, added_by: addedBy }))).select("id");
    if (error) {
      if (removed > 0) scheduleGroceryRebuild(to);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    copied = ins?.length ?? 0;
  }
  // Office days repeat week to week: carry the lunch locations across too. Best effort (the table arrives with 0007).
  const { data: lunchSrc } = await supa
    .from("lunch_locations")
    .select("planned_for, person, location")
    .gte("planned_for", from)
    .lte("planned_for", addDays(from, 6));
  for (const r of (lunchSrc ?? []).filter(open)) {
    await supa
      .from("lunch_locations")
      .upsert(
        { planned_for: addDays(r.planned_for as string, shiftDays), person: r.person, location: r.location, updated_by: addedBy },
        { onConflict: "planned_for,person", ignoreDuplicates: mode === "fill_empty" },
      );
  }
  if (copied > 0 || removed > 0) scheduleGroceryRebuild(to);
  return NextResponse.json({ from_week: from, to_week: to, mode, copied, skipped, removed });
}
