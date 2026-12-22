import { NextRequest } from "next/server";
import { fakeSupabase } from "@/lib/test/fake-supabase";

let db: ReturnType<typeof fakeSupabase>;
const update = jest.fn(async () => ({}));
const retrieve = jest.fn(async () => ({ in_trash: false }));
jest.mock("@/lib/supabase/server", () => ({ supabaseAdmin: () => db }));
jest.mock("@/lib/cache-tags", () => ({ bustPlan: jest.fn(), bustRecipes: jest.fn() }));
jest.mock("@/lib/notion", () => ({ notionClient: () => ({ pages: { update, retrieve } }) }));
const sync = jest.fn(async (id: string) => {
  // The page comes back from Notion as a fresh row: no photo, no history.
  db.from("recipes").insert({ id, title: "Laksa", image_url: null, last_made: null }).then(() => {});
  return { ok: true };
});
jest.mock("@/lib/notion-sync", () => ({ syncRecipePage: (id: string) => sync(id) }));
const rebuild = jest.fn();
jest.mock("@/lib/grocery/auto-build", () => ({ scheduleGroceryRebuild: (...w: string[]) => rebuild(...w) }));

import { addDays, todayInTz, weekMondayOf } from "@/lib/week";
import { DELETE, PUT } from "./route";

const ID = "11111111-1111-4111-8111-111111111111";
const at = { params: Promise.resolve({ id: ID }) };
const put = (body: unknown, role = "johnny") => PUT(new NextRequest(`http://x.test/api/recipes/${ID}`, { method: "PUT", headers: { cookie: `gg_role=${role}` }, body: JSON.stringify(body) }), at);
const del = (role = "johnny", query = "") => DELETE(new NextRequest(`http://x.test/api/recipes/${ID}${query}`, { method: "DELETE", headers: { cookie: `gg_role=${role}` } }), { params: Promise.resolve({ id: ID }) });
type Rows = Record<string, unknown>[];
const house = (more: Record<string, Rows> = {}) => {
  const t: { recipes: Rows; planned_meals: Rows; cook_log: Rows } = { recipes: [{ id: ID, title: "Laksa", image_url: "https://img.test/laksa.jpg", last_made: null }], planned_meals: [], cook_log: [], ...more };
  db = fakeSupabase(t);
  return t;
};

beforeEach(() => {
  update.mockReset().mockResolvedValue({});
  retrieve.mockReset().mockResolvedValue({ in_trash: false });
  sync.mockClear();
  rebuild.mockClear();
});

const today = todayInTz();
const meal = (id: number, days: number, more: Record<string, unknown> = {}) => ({
  id,
  recipe_id: ID,
  custom_text: null,
  planned_for: addDays(today, days),
  week_of: weekMondayOf(addDays(today, days)),
  slot: "dinner",
  eaters: "both",
  position: 0,
  note: null,
  planned_servings: null,
  added_by: "Lydia",
  added_at: "2026-12-01T00:00:00Z",
  cooked_at: null,
  cooked_by: null,
  leftover_of: null,
  ...more,
});

describe("deleting a recipe", () => {
  test("an untried dish goes to the Notion trash and leaves the app", async () => {
    const t = house();
    expect((await del()).status).toBe(200);
    expect(update).toHaveBeenCalledWith({ page_id: ID, in_trash: true });
    expect(t.recipes).toHaveLength(0);
    expect(rebuild.mock.calls.flat()).toEqual([]); // no week had it
  });

  test("past meals keep the name, coming ones leave the plan and the shopping list", async () => {
    const t = house({
      planned_meals: [meal(1, -9, { cooked_at: "2026-12-10T10:00:00Z", note: "less salt" }), meal(2, -1), meal(3, 0, { cooked_at: "2026-12-22T10:00:00Z" }), meal(4, 0, { slot: "lunch" }), meal(5, 3), meal(6, 1, { leftover_of: 2 }), { ...meal(7, 3), recipe_id: "other" }],
    });
    expect((await del("johnny", "?ahead=2")).status).toBe(200);
    expect(t.planned_meals.map((m) => [m.id, m.recipe_id, m.custom_text])).toEqual([
      [1, null, "Laksa"],
      [2, null, "Laksa"],
      [3, null, "Laksa"],
      [6, null, "Laksa"], // the leftovers of a meal that was eaten are still in the fridge
      [7, "other", null],
    ]);
    expect(t.planned_meals[0].note).toBe("less salt");
    expect(new Set(rebuild.mock.calls[0])).toEqual(new Set([weekMondayOf(today), weekMondayOf(addDays(today, 3))]));
  });

  test("it is refused when more meals are coming than the sheet named", async () => {
    const t = house({ planned_meals: [meal(1, -9), meal(2, 1), meal(3, 2, { leftover_of: 2 }), meal(4, 4)] });
    const res = await del("johnny", "?ahead=1");
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: expect.stringMatching(/planned since/), ahead: 2, next: addDays(today, 1) });
    expect((await del()).status).toBe(409); // a sheet that named none
    expect(update).not.toHaveBeenCalled();
    expect(t.planned_meals).toHaveLength(4);
    expect((await del("johnny", "?ahead=2")).status).toBe(200); // the leftovers were never counted apart
    expect(t.planned_meals.map((m) => m.id)).toEqual([1]);
  });

  test("a meal whose leftovers were ticked was cooked too, ticked or not", async () => {
    const t = house({ planned_meals: [meal(1, 0, { slot: "lunch" }), meal(2, 0, { leftover_of: 1, cooked_at: "2026-12-22T10:00:00Z" })] });
    expect((await del("johnny", "?ahead=1")).status).toBe(200);
    expect(t.planned_meals.map((m) => [m.id, m.custom_text])).toEqual([[1, "Laksa"], [2, "Laksa"]]);
  });

  test("a refusal from Notion leaves everything as it was", async () => {
    const meals = [meal(1, -9), meal(2, 3)];
    const t = house({ planned_meals: meals.map((m) => ({ ...m })) });
    update.mockRejectedValueOnce(new Error("no answer in time"));
    expect((await del("johnny", "?ahead=1")).status).toBe(502);
    update.mockRejectedValueOnce(new Error("no answer in time"));
    retrieve.mockRejectedValueOnce(new Error("nor now"));
    expect((await del("johnny", "?ahead=1")).status).toBe(502);
    expect(update).toHaveBeenCalledTimes(2);
    expect(t.recipes).toHaveLength(1);
    expect(t.planned_meals.map((m) => [m.id, m.recipe_id])).toEqual([[1, ID], [2, ID]]);
  });

  test("a page already in the trash is no reason to stop", async () => {
    const t = house({ planned_meals: [meal(1, -9)] });
    update.mockRejectedValueOnce(new Error("Can't edit a page that is in the trash"));
    retrieve.mockResolvedValueOnce({ in_trash: true });
    expect((await del()).status).toBe(200);
    expect(t.recipes).toHaveLength(0);
    expect(t.planned_meals[0]).toMatchObject({ recipe_id: null, custom_text: "Laksa" });
    expect(update).toHaveBeenCalledTimes(1); // and it is never taken back out
  });

  test("a row that will not go is put back whole, Notion page included", async () => {
    const t = { recipes: [{ id: ID, title: "Laksa", last_made: null }], planned_meals: [meal(1, -9), meal(2, 3)] as Record<string, unknown>[], cook_log: [] };
    db = fakeSupabase(t, { recipes: "delete" });
    expect((await del("johnny", "?ahead=1")).status).toBe(500);
    expect(update).toHaveBeenLastCalledWith({ page_id: ID, in_trash: false });
    expect(t.planned_meals.map((m) => [m.id, m.recipe_id, m.custom_text])).toEqual([[1, ID, null], [2, ID, null]]);
    expect(t.planned_meals[1]).not.toHaveProperty("week_of"); // the database works it out, and refuses to be told

    const u = { recipes: [{ id: ID, title: "Laksa" }], planned_meals: [meal(1, -9), meal(2, 3)] as Record<string, unknown>[], cook_log: [] };
    db = fakeSupabase(u, { planned_meals: "update" });
    expect((await del("johnny", "?ahead=1")).status).toBe(500);
    expect(u.recipes).toHaveLength(1);
    expect(u.planned_meals.map((m) => [m.id, m.recipe_id])).toEqual([[1, ID], [2, ID]]);
  });

  test("the sorting deck cannot take a dish that has been planned since", async () => {
    for (const table of ["planned_meals", "cook_log"]) {
      const t = house({ [table]: [{ id: 1, recipe_id: ID }] });
      expect((await del("johnny", "?untried=1")).status).toBe(409);
      expect(t.recipes).toHaveLength(1);
    }
    expect(update).not.toHaveBeenCalled();
  });

  test("a second tap on a dish already gone is fine", async () => {
    house({ recipes: [] });
    expect((await del()).status).toBe(200);
    expect(update).not.toHaveBeenCalled();
  });

  test("the cook can neither delete nor bring back", async () => {
    const t = house();
    expect((await del("helper")).status).toBe(403);
    expect((await put({}, "helper")).status).toBe(403);
    expect(t.recipes).toHaveLength(1);
  });

  test("the sorting deck's Undo brings back the page and its photo", async () => {
    const t = house();
    await del("johnny", "?untried=1");
    expect((await put({ image_url: "https://img.test/laksa.jpg" })).status).toBe(200);
    expect(update).toHaveBeenLastCalledWith({ page_id: ID, in_trash: false });
    expect(t.recipes[0]).toMatchObject({ id: ID, image_url: "https://img.test/laksa.jpg" });
  });
});
