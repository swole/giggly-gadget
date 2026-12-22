// The shelves on the Recipes page: a few short, purposeful rows in place of one long list.
// Pure and tested. A shelf with fewer than three dishes is not worth a heading.
import { addDays } from "@/lib/week";
import type { LibraryRecipe } from "./types";
import { minutesOf } from "./types";

export type ShelfKey = "pinned" | "goto" | "missed" | "quicknew" | "unrated";
export type Shelf = { key: ShelfKey; title: string; recipes: LibraryRecipe[] };

const MIN = 3;
export const MISSED_AFTER_DAYS = 28;

const byTimes = (a: LibraryRecipe, b: LibraryRecipe) =>
  b.stats.times - a.stats.times || (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title);

/** Cooking off the plan counts too. */
const lastHad = (r: LibraryRecipe) => [r.stats.last ?? "0", r.last_made ?? "0"].sort()[1];

export function buildShelves(rs: LibraryRecipe[], today: string): Shelf[] {
  const cutoff = addDays(today, -MISSED_AFTER_DAYS);
  const shelves: Shelf[] = [
    {
      key: "pinned",
      title: "Pinned to try",
      recipes: rs.filter((r) => r.status === "new" && r.want_to_try),
    },
    { key: "goto", title: "Go-tos", recipes: rs.filter((r) => r.status === "goto").sort(byTimes) },
    {
      key: "missed",
      title: "Liked, not had lately",
      recipes: rs
        .filter((r) => r.status === "goto" && !r.stats.next && lastHad(r) <= cutoff)
        .sort((a, b) => lastHad(a).localeCompare(lastHad(b)) || byTimes(a, b)),
    },
    {
      key: "quicknew",
      title: "New and under 30 minutes",
      recipes: rs
        .filter((r) => r.status === "new" && !r.want_to_try && (minutesOf(r) ?? 999) <= 30)
        .sort((a, b) => (minutesOf(a) ?? 0) - (minutesOf(b) ?? 0) || a.title.localeCompare(b.title)),
    },
    {
      key: "unrated",
      title: "Had it, not rated yet",
      recipes: rs
        .filter((r) => r.stats.eaten > 0 && r.rating === null)
        .sort((a, b) => (b.stats.last ?? "").localeCompare(a.stats.last ?? "")),
    },
  ];
  return shelves.filter((s) => s.recipes.length >= MIN);
}

/** Cuisines with their dish counts, biggest first; "Other" is no cuisine, so it goes last. */
export function cuisineCounts(rs: LibraryRecipe[]): [string, number][] {
  const n = new Map<string, number>();
  for (const r of rs) if (r.cuisine) n.set(r.cuisine, (n.get(r.cuisine) ?? 0) + 1);
  return Array.from(n).sort((a, b) => Number(a[0] === "Other") - Number(b[0] === "Other") || b[1] - a[1] || a[0].localeCompare(b[0]));
}
