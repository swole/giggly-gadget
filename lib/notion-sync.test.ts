import { fakeSupabase } from "@/lib/test/fake-supabase";

let db: ReturnType<typeof fakeSupabase>;
let pages: Record<string, unknown>[] = [];
let during: () => void = () => {};
jest.mock("@/lib/supabase/server", () => ({ supabaseAdmin: () => db }));
jest.mock("./supabase/server", () => ({ supabaseAdmin: () => db }));
const retrieve = jest.fn();
jest.mock("./notion", () => ({
  NOTION_RECIPES_DATA_SOURCE_ID: "aa-bb",
  notionClient: () => ({ dataSources: { query: async () => (during(), { results: pages, has_more: false }) }, pages: { retrieve: (a: { page_id: string }) => retrieve(a.page_id) } }),
}));
const rebuild = jest.fn();
jest.mock("@/lib/grocery/auto-build", () => ({ scheduleGroceryRebuild: (...w: string[]) => rebuild(...w) }));

import { addDays, todayInTz, weekMondayOf } from "@/lib/week";
import { syncRecipePage, syncRecipesFromNotion } from "./notion-sync";

const OLD = "2026-01-01T00:00:00.000Z";
const today = todayInTz();
const row = (id: string) => ({ id, title: `Dish ${id}`, notion_updated_at: OLD, image_url: null, last_made: null, synced_at: OLD });
const page = (id: string, source = "Johnny") => ({ id, last_edited_time: OLD, properties: { Title: { title: [{ plain_text: `Dish ${id}` }] }, Source: { select: { name: source } } } });
const meal = (id: number, recipe_id: string, days: number) => ({ id, recipe_id, custom_text: null, planned_for: addDays(today, days), slot: "dinner", cooked_at: null, leftover_of: null });
const ids = Array.from({ length: 25 }, (_, i) => `r${i}`);

beforeEach(() => {
  rebuild.mockClear();
  retrieve.mockReset().mockResolvedValue({ in_trash: true, parent: { data_source_id: "aabb" } });
  during = () => {};
  pages = ids.map((id) => page(id));
});

test("a page trashed in Notion takes its row, and its past meals keep the name", async () => {
  const t = { recipes: [...ids, "gone"].map(row) as Record<string, unknown>[], planned_meals: [meal(1, "gone", -3), meal(2, "gone", 2), meal(3, "r1", 2)] as Record<string, unknown>[] };
  db = fakeSupabase(t);
  const r = await syncRecipesFromNotion();
  expect([r.removed, r.errors]).toEqual([1, []]);
  expect(t.recipes).toHaveLength(25);
  expect(t.planned_meals.map((m) => [m.id, m.recipe_id, m.custom_text])).toEqual([[1, null, "Dish gone"], [3, "r1", null]]);
  expect(rebuild).toHaveBeenCalledWith(weekMondayOf(addDays(today, 2)));
});

test("a recipe brought back while the sync was walking stays", async () => {
  const t = { recipes: [...ids, "back"].map(row) as Record<string, unknown>[], planned_meals: [] };
  db = fakeSupabase(t);
  during = () => {
    t.recipes[25].synced_at = new Date(Date.now() + 5).toISOString();
  };
  const r = await syncRecipesFromNotion();
  expect(r.removed).toBe(0);
  expect(t.recipes).toHaveLength(26);
});

test("a page turned into a Reference leaves the same way", async () => {
  const t = { recipes: ids.map(row) as Record<string, unknown>[], planned_meals: [meal(1, "r0", -3)] as Record<string, unknown>[] };
  db = fakeSupabase(t);
  pages[0] = page("r0", "Reference");
  await syncRecipesFromNotion();
  expect(t.recipes).toHaveLength(24);
  expect(t.planned_meals[0]).toMatchObject({ recipe_id: null, custom_text: "Dish r0" });
});

test("a page the walk missed but Notion still has stays, and so does one Notion cannot answer for", async () => {
  const t = { recipes: [...ids, "missed", "unknown", "moved", "erased"].map(row) as Record<string, unknown>[], planned_meals: [meal(1, "missed", -3), meal(2, "unknown", -3)] as Record<string, unknown>[] };
  db = fakeSupabase(t);
  retrieve.mockImplementation(async (id: string) => {
    if (id === "unknown") throw new Error("Notion is down");
    if (id === "erased") throw Object.assign(new Error("not found"), { code: "object_not_found" });
    return { in_trash: false, parent: { data_source_id: id === "moved" ? "elsewhere" : "AABB" } };
  });
  const r = await syncRecipesFromNotion();
  expect(t.recipes.map((x) => x.id)).toEqual([...ids, "missed", "unknown"]);
  expect(t.planned_meals.map((m) => m.recipe_id)).toEqual(["missed", "unknown"]);
  expect([r.removed, r.errors]).toEqual([2, [{ recipe: "cleanup unknown", error: "Notion is down" }]]);
});

test("syncing one page that became a Reference keeps its past meals too", async () => {
  const t = { recipes: ids.map(row) as Record<string, unknown>[], planned_meals: [meal(1, "r0", -3), meal(2, "r0", 2)] as Record<string, unknown>[] };
  db = fakeSupabase(t);
  retrieve.mockResolvedValue(page("r0", "Reference"));
  expect(await syncRecipePage("r0")).toEqual({ ok: true });
  expect(t.recipes).toHaveLength(24);
  expect(t.planned_meals).toEqual([expect.objectContaining({ id: 1, recipe_id: null, custom_text: "Dish r0" })]);
  expect(rebuild).toHaveBeenCalledWith(weekMondayOf(addDays(today, 2)));
  expect(await syncRecipePage("r0")).toEqual({ ok: true }); // and again is fine
});
