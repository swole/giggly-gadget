import { applyFilters, facetCounts, inTab, NO_FILTERS, parseView, pickedBy, sortRecipes, viewToQuery, type View } from "./filter";
import { buildShelves, cuisineCounts } from "./shelves";
import { NO_STATS, statusOf, type PlanStats } from "./status";
import type { LibraryRecipe } from "./types";

let n = 0;
function r(title: string, o: Omit<Partial<LibraryRecipe>, "stats"> & { stats?: Partial<PlanStats> } = {}): LibraryRecipe {
  const stats = { ...NO_STATS, ...o.stats };
  const base = {
    id: `id-${++n}`, title, image_url: null, cuisine: "Chinese", meal_type: "Dinner", tags: [], prep_min: 10, cook_min: 10,
    servings: 2, last_made: null, want_to_try: false, source: "Johnny", rating: null, difficulty: "Easy", source_url: null, ingredients: [],
    ...o,
    stats,
  };
  return { ...base, status: statusOf(base, stats) };
}
const names = (rs: LibraryRecipe[]) => rs.map((x) => x.title);
const TODAY = "2026-12-22";

const LIB = [
  r("Congee", { rating: 5, stats: { times: 4, eaten: 4, last: "2026-10-20" } }),
  r("Egg wrap", { rating: 5, meal_type: "Breakfast", cuisine: "American", stats: { times: 11, eaten: 10, last: "2026-12-21", next: "2026-12-23" } }),
  r("Green pepper pork", { rating: 3, stats: { times: 2, eaten: 2, last: "2026-10-12" } }),
  r("Steak", { cuisine: "French", prep_min: 10, cook_min: 40, tags: ["Date Night"], want_to_try: true }),
  r("Pancake", { cuisine: "Korean", source: "Claude", tags: ["Lydia", "Vegetarian"] }),
];

describe("tabs and sort", () => {
  it("splits never tried from go-tos", () => {
    expect(names(LIB.filter((x) => inTab(x, "try")))).toEqual(["Steak", "Pancake"]);
    expect(names(LIB.filter((x) => inTab(x, "goto")))).toEqual(["Congee", "Egg wrap"]);
  });
  it("go-tos lead with the most planned, to-try with the pinned", () => {
    expect(names(sortRecipes(LIB.filter((x) => inTab(x, "goto")), "best", "goto"))).toEqual(["Egg wrap", "Congee"]);
    expect(names(sortRecipes(LIB.filter((x) => inTab(x, "try")), "best", "try"))).toEqual(["Steak", "Pancake"]);
  });
});

describe("filters", () => {
  it("narrows by time, tag and who picked it", () => {
    expect(names(applyFilters(LIB, { ...NO_FILTERS, time: 30, cuisine: ["French", "Korean"] }))).toEqual(["Pancake"]);
    expect(names(applyFilters(LIB, { ...NO_FILTERS, tag: ["Date Night"] }))).toEqual(["Steak"]);
    expect(names(applyFilters(LIB, { ...NO_FILTERS, by: "Lydia" }))).toEqual(["Pancake"]);
  });
  it("credits Lydia's tagged imports to her alone", () => {
    expect(pickedBy({ source: "Johnny", tags: ["Lydia"] }, "Johnny")).toBe(false);
    expect(pickedBy({ source: "Johnny", tags: ["Lydia"] }, "Lydia")).toBe(true);
  });
  it("counts what each option would show given the rest", () => {
    const c = facetCounts(LIB, { ...NO_FILTERS, meal: ["Dinner"], cuisine: ["French"] });
    expect(c.cuisine).toMatchObject({ Chinese: 2, French: 1, Korean: 1, American: 0 });
    expect(c.meal).toMatchObject({ Dinner: 1, Breakfast: 0 });
    expect(c.time[30]).toBe(0);
  });
});

describe("the address bar", () => {
  it("round-trips a view and ignores nonsense", () => {
    const v: View = { tab: "try", q: "tofu", sort: "quick", filters: { meal: ["Dinner"], cuisine: ["Korean"], time: 30, tag: ["Vegetarian"], by: "Lydia" } };
    expect(parseView(new URLSearchParams(viewToQuery(v)))).toEqual(v);
    expect(viewToQuery({ tab: "browse", q: " ", sort: "best", filters: NO_FILTERS })).toBe("");
    expect(parseView(new URLSearchParams("show=nope&time=7&meal=Brunch"))).toEqual({ tab: "browse", q: "", sort: "best", filters: NO_FILTERS });
  });
});

describe("shelves", () => {
  const many = (k: number, f: (i: number) => LibraryRecipe) => Array.from({ length: k }, (_, i) => f(i));
  it("drops shelves too short to be worth a heading", () => {
    expect(buildShelves(LIB, TODAY)).toEqual([]);
  });
  it("liked dishes come back after four weeks away, longest away first", () => {
    const rs = [
      ...many(3, (i) => r(`old ${i}`, { rating: 5, stats: { times: 1, eaten: 1, last: `2026-10-0${3 - i}` } })),
      r("recent", { rating: 5, stats: { times: 1, eaten: 1, last: "2026-12-10" } }),
      r("booked", { rating: 5, stats: { times: 2, eaten: 1, last: "2026-10-01", next: "2026-12-24" } }),
    ];
    const missed = buildShelves(rs, TODAY).find((s) => s.key === "missed");
    expect(names(missed!.recipes)).toEqual(["old 2", "old 1", "old 0"]);
  });
  it("lists cuisines by size with Other last", () => {
    const rs = [...many(3, () => r("x", { cuisine: "Other" })), ...many(2, () => r("y", { cuisine: "Thai" }))];
    expect(cuisineCounts(rs)).toEqual([["Thai", 2], ["Other", 3]]);
  });
});

test("a dish cooked off the plan last week is not one you have missed", () => {
  const missed = (last_made: string | null) => buildShelves(["A", "B", "C", "D"].map((t) => r(t, { rating: 5, last_made: t === "A" ? last_made : null, stats: { times: 1, eaten: 1, last: "2026-09-01" } })), TODAY).find((s) => s.key === "missed")?.recipes.length ?? 0;
  expect(missed(null)).toBe(4);
  expect(missed("2026-12-18")).toBe(3);
});
