// Which rows "Copy last week" creates. Pure and tested; the route only reads and writes.
import { addDays } from "@/lib/week";

type Src = {
  planned_for: string;
  slot: string;
  recipe_id: string | null;
  custom_text: string | null;
  eaters: string;
  position: number;
  note: string | null;
};
type Existing = Pick<Src, "planned_for" | "slot" | "recipe_id" | "custom_text">;

/** A meal is a day and mealtime with every dish in it: dinner's soup, greens and rice travel together. */
export function copyRows(src: Src[], existing: Existing[], shiftDays: number, mode: "fill_empty" | "replace"): { rows: Src[]; skipped: number } {
  const cell = (m: { planned_for: string; slot: string }) => `${m.planned_for}|${m.slot}`;
  const dish = (m: Existing) => `${cell(m)}|${m.recipe_id ?? `text:${m.custom_text ?? ""}`}`;
  const occupied = new Set(existing.map(cell));
  const present = new Set(existing.map(dish));
  const rows: Src[] = [];
  let skipped = 0;
  for (const m of src) {
    const next = { ...m, planned_for: addDays(m.planned_for, shiftDays) };
    if (present.has(dish(next)) || (mode === "fill_empty" && occupied.has(cell(next)))) {
      skipped++;
      continue;
    }
    present.add(dish(next));
    rows.push(next);
  }
  return { rows, skipped };
}
