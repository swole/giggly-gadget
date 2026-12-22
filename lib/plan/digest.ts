// The week as a WhatsApp message for Shallaine: who is home, each day's dishes, and every
// note written for the cook, so nothing depends on opening the link.
import type { LunchLocationRow, PlannedMeal, Slot, TripRow } from "./types";
import { mealTitle, SLOT_LABEL } from "./types";
import { lunchAway, packNote } from "./lunch";
import { mealTravel, travellersAt, tripSummary } from "./travel";
import { formatDayLong, formatWeekRange, weekDates } from "@/lib/week";
import { EATERS_LABEL } from "@/lib/portions";

const ORDER: Slot[] = ["breakfast", "lunch", "dinner", "snack"];

export function weekDigest(
  weekOf: string,
  meals: PlannedMeal[],
  byId: Record<string, { title: string }>,
  lunch: LunchLocationRow[] = [],
  trips: TripRow[] = [],
): string {
  const lines: string[] = [`*Meals for ${formatWeekRange(weekOf)}*`];
  // Trips first: she needs to know who she is cooking for before the menu.
  for (const t of trips) lines.push(tripSummary(t));
  for (const d of weekDates(weekOf)) {
    const day = meals.filter((m) => m.planned_for === d);
    if (day.length === 0) continue;
    lines.push("", `*${formatDayLong(d)}*`);
    for (const slot of ORDER) {
      const ms = day.filter((m) => m.slot === slot).sort((a, b) => a.position - b.position || a.id - b.id);
      if (ms.length === 0) continue;
      const dishes = ms.map((m) => {
        const eaters = mealTravel(m, trips).eaters;
        const who = eaters && eaters !== "both" ? ` (${EATERS_LABEL[eaters]})` : "";
        return `${m.leftover_of !== null ? "leftover " : ""}${mealTitle(m, byId)}${who}`;
      });
      lines.push(`${SLOT_LABEL[slot]}: ${dishes.join(" + ")}`);
      for (const m of ms) if (m.note) lines.push(`   Note${ms.length > 1 ? `, ${mealTitle(m, byId)}` : ""}: ${m.note}`);
      const pack = slot === "lunch" ? packNote(lunchAway(lunch, d, travellersAt(trips, d, "lunch"))) : null;
      if (pack) lines.push(`   ${pack}`);
    }
  }
  return lines.join("\n");
}
