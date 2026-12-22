// What the Recipes page can narrow by, and how many dishes each choice would leave.
// Pure and tested. The page keeps these in the URL so Back returns to the same shelf.
import type { LibraryRecipe } from "./types";
import { minutesOf } from "./types";

export type Tab = "browse" | "try" | "goto" | "all";
export type Sort = "best" | "az" | "times" | "quick";

export type Filters = {
  meal: string[];
  cuisine: string[];
  /** Ready in this many minutes or less. */
  time: number | null;
  tag: string[];
  by: string | null;
};

export const NO_FILTERS: Filters = { meal: [], cuisine: [], time: null, tag: [], by: null };

export const MEALS = ["Breakfast", "Lunch", "Dinner", "Side", "Snack", "Dessert"];
export const TIMES = [15, 30, 45];
/** Tags worth a filter. The rest are bookkeeping, or already covered by Meal and Time. */
export const TAGS = ["Heart Healthy", "Vegetarian", "Vegan", "Meal Prep Friendly", "Comfort Food", "Date Night", "Guest Worthy", "Spicy"];
export const PEOPLE = ["Johnny", "Lydia"];

type Facet = keyof Filters;

function passes(r: LibraryRecipe, f: Filters, skip?: Facet): boolean {
  if (skip !== "meal" && f.meal.length > 0 && !(r.meal_type && f.meal.includes(r.meal_type))) return false;
  if (skip !== "cuisine" && f.cuisine.length > 0 && !(r.cuisine && f.cuisine.includes(r.cuisine))) return false;
  if (skip !== "time" && f.time !== null) {
    const m = minutesOf(r);
    if (m === null || m > f.time) return false;
  }
  // Tags narrow together: heart healthy AND vegetarian.
  if (f.tag.some((t) => !(r.tags ?? []).includes(t))) return false;
  if (skip !== "by" && f.by !== null && !pickedBy(r, f.by)) return false;
  return true;
}

/** Lydia's saved videos were imported under other names and carry her tag instead. */
export function pickedBy(r: Pick<LibraryRecipe, "source" | "tags">, who: string): boolean {
  const lydia = r.source === "Lydia" || (r.tags ?? []).includes("Lydia");
  return who === "Lydia" ? lydia : r.source === who && !lydia;
}

export function applyFilters<T extends LibraryRecipe>(rs: T[], f: Filters): T[] {
  return rs.filter((r) => passes(r, f));
}

export function countFilters(f: Filters): number {
  return f.meal.length + f.cuisine.length + f.tag.length + (f.time !== null ? 1 : 0) + (f.by !== null ? 1 : 0);
}

/** How many dishes each option would show, given everything else already chosen. */
export function facetCounts(rs: LibraryRecipe[], f: Filters) {
  const n = (skip: Facet | undefined, test: (r: LibraryRecipe) => boolean) => rs.filter((r) => passes(r, f, skip) && test(r)).length;
  const cuisines = Array.from(new Set(rs.map((r) => r.cuisine).filter((c): c is string => !!c)));
  return {
    meal: Object.fromEntries(MEALS.map((m) => [m, n("meal", (r) => r.meal_type === m)])),
    cuisine: Object.fromEntries(cuisines.map((c) => [c, n("cuisine", (r) => r.cuisine === c)])),
    time: Object.fromEntries(TIMES.map((t) => [t, n("time", (r) => (minutesOf(r) ?? Infinity) <= t)])),
    tag: Object.fromEntries(TAGS.map((t) => [t, n(undefined, (r) => (r.tags ?? []).includes(t))])),
    by: Object.fromEntries(PEOPLE.map((p) => [p, n("by", (r) => pickedBy(r, p))])),
  };
}

export function inTab(r: LibraryRecipe, tab: Tab): boolean {
  if (tab === "try") return r.status === "new";
  if (tab === "goto") return r.status === "goto";
  return true;
}

const byTitle = (a: LibraryRecipe, b: LibraryRecipe) => a.title.localeCompare(b.title);
const byTimes = (a: LibraryRecipe, b: LibraryRecipe) =>
  b.stats.times - a.stats.times || (b.rating ?? 0) - (a.rating ?? 0) || byTitle(a, b);

export function sortRecipes<T extends LibraryRecipe>(rs: T[], sort: Sort, tab: Tab): T[] {
  const by =
    sort === "times" || (sort === "best" && tab === "goto")
      ? byTimes
      : sort === "quick"
        ? (a: T, b: T) => (minutesOf(a) ?? 999) - (minutesOf(b) ?? 999) || byTitle(a, b)
        : sort === "best" && tab === "try"
          ? (a: T, b: T) => Number(b.want_to_try) - Number(a.want_to_try) || byTitle(a, b)
          : byTitle;
  return rs.slice().sort(by);
}

// ---- URL ----

export type View = { tab: Tab; q: string; filters: Filters; sort: Sort };

const list = (v: string | null, allowed?: string[]) =>
  (v ?? "").split(",").map((s) => s.trim()).filter((s) => s && (!allowed || allowed.includes(s)));

export function parseView(p: { get(name: string): string | null }): View {
  const tab = p.get("show");
  const sort = p.get("sort");
  const time = Number(p.get("time"));
  const by = p.get("by");
  return {
    tab: tab === "try" || tab === "goto" || tab === "all" ? tab : "browse",
    q: (p.get("q") ?? "").slice(0, 80),
    sort: sort === "az" || sort === "times" || sort === "quick" ? sort : "best",
    filters: {
      meal: list(p.get("meal"), MEALS),
      cuisine: list(p.get("cuisine")).slice(0, 12),
      time: TIMES.includes(time) ? time : null,
      tag: list(p.get("tag"), TAGS),
      by: by && PEOPLE.includes(by) ? by : null,
    },
  };
}

export function viewToQuery(v: View): string {
  const p = new URLSearchParams();
  if (v.tab !== "browse") p.set("show", v.tab);
  if (v.q.trim()) p.set("q", v.q.trim());
  if (v.filters.meal.length) p.set("meal", v.filters.meal.join(","));
  if (v.filters.cuisine.length) p.set("cuisine", v.filters.cuisine.join(","));
  if (v.filters.time !== null) p.set("time", String(v.filters.time));
  if (v.filters.tag.length) p.set("tag", v.filters.tag.join(","));
  if (v.filters.by) p.set("by", v.filters.by);
  if (v.sort !== "best") p.set("sort", v.sort);
  const s = p.toString();
  return s ? `?${s}` : "";
}
