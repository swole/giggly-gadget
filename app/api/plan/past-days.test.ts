import { NextRequest } from "next/server";
import { fakeSupabase } from "@/lib/test/fake-supabase";

let db: ReturnType<typeof fakeSupabase>;
const rebuild = jest.fn();
jest.mock("@/lib/supabase/server", () => ({ supabaseAdmin: () => db }));
jest.mock("@/lib/grocery/auto-build", () => ({ scheduleGroceryRebuild: (w: string) => rebuild(w) }));
jest.mock("@/lib/plan/analysis", () => ({ analyseRecipes: async () => ({ classByRecipe: {}, proteinByRecipe: {} }) }));
jest.mock("@/lib/library/queries", () => ({
  listLibrary: async () => Array.from({ length: 30 }, (_, i) => ({ id: `r${i}`, title: `Dish ${i}`, meal_type: ["Breakfast", "Lunch", "Dinner"][i % 3], cuisine: "Chinese", tags: [], source: "Johnny", rating: null, want_to_try: false, last_made: null, prep_min: 5, cook_min: 5, stats: { times: 0, eaten: 0, last: null, next: null }, status: "new", ingredients: [] })),
}));

import { POST as clear } from "./clear/route";
import { POST as copy } from "./copy/route";
import { POST as randomize } from "./randomize/route";

// Wednesday in the week of Monday 21 December.
beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-23T04:00:00Z"), doNotFake: ["nextTick", "setImmediate", "setTimeout", "queueMicrotask"] });
  rebuild.mockClear();
});
afterEach(() => jest.useRealTimers());

const WEEK = "2026-12-21";
const call = async (route: (r: NextRequest) => Promise<Response>, body: object) => {
  const res = await route(new NextRequest("http://x.test/api/plan", { method: "POST", headers: { cookie: "gg_role=johnny" }, body: JSON.stringify(body) }));
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};
const meal = (id: number, planned_for: string, slot: string, o: object = {}) => ({ id, planned_for, slot, recipe_id: `old${id}`, custom_text: null, eaters: "both", position: 0, note: null, cooked_at: null, leftover_of: null, ...o });
const days = (rows: Record<string, unknown>[]) => rows.map((r) => String(r.planned_for)).sort();

describe("days already gone keep their record", () => {
  test("rolling the week midweek fills today onwards only", async () => {
    const t = { planned_meals: [] as Record<string, unknown>[] };
    db = fakeSupabase(t);
    expect((await call(randomize, { week_of: WEEK })).status).toBe(200);
    expect(t.planned_meals.length).toBeGreaterThan(0);
    expect(days(t.planned_meals)[0]).toBe("2026-12-23");
  });

  test("starting over leaves Monday, and a mealtime with something cooked in it", async () => {
    const t = { planned_meals: [meal(1, "2026-12-21", "dinner"), meal(2, "2026-12-23", "lunch", { cooked_at: "2026-12-23T03:00:00Z" }), meal(3, "2026-12-23", "lunch"), meal(4, "2026-12-24", "dinner")] as Record<string, unknown>[] };
    db = fakeSupabase(t);
    await call(randomize, { week_of: WEEK, mode: "replace" });
    const ids = t.planned_meals.map((m) => m.id);
    expect(ids).toEqual(expect.arrayContaining([1, 2, 3]));
    expect(ids).not.toContain(4);
  });

  test("a day that has gone cannot be rolled", async () => {
    db = fakeSupabase({ planned_meals: [] });
    expect((await call(randomize, { week_of: WEEK, days: ["2026-12-21"] })).status).toBe(400);
  });

  test("a dish on a day that has gone cannot be swapped, alone or with others", async () => {
    const t = { planned_meals: [meal(1, "2026-12-21", "dinner"), meal(4, "2026-12-24", "dinner")] as Record<string, unknown>[] };
    db = fakeSupabase(t);
    expect((await call(randomize, { week_of: WEEK, replace_ids: [1] })).status).toBe(400);
    expect(t.planned_meals.map((m) => m.id)).toEqual([1, 4]);
    expect((await call(randomize, { week_of: WEEK, replace_ids: [1, 4] })).status).toBe(200);
    expect(t.planned_meals.map((m) => m.id)).toContain(1);
    expect(t.planned_meals.map((m) => m.id)).not.toContain(4);
  });

  test("on a Sunday, that Sunday's dish can still be swapped", async () => {
    jest.setSystemTime(new Date("2026-12-27T04:00:00Z"));
    const t = { planned_meals: [meal(1, "2026-12-26", "dinner"), meal(7, "2026-12-27", "dinner")] as Record<string, unknown>[] };
    db = fakeSupabase(t);
    expect((await call(randomize, { week_of: WEEK, filters: {}, replace_ids: [7] })).status).toBe(200);
    expect(t.planned_meals.map((m) => m.id)).toContain(1);
    expect(t.planned_meals.map((m) => m.id)).not.toContain(7);
    expect(days(t.planned_meals)).toEqual(["2026-12-26", "2026-12-27"]);
    expect((await call(randomize, { week_of: WEEK })).status).toBe(400); // the week as a whole is over
  });

  test("a roll that takes meals off and then fails still rebuilds the list", async () => {
    db = fakeSupabase({ planned_meals: [meal(4, "2026-12-24", "dinner")] }, { planned_meals: "insert" });
    expect((await call(randomize, { week_of: WEEK, mode: "replace" })).status).toBe(500);
    expect(rebuild).toHaveBeenCalledWith(WEEK);
  });

  test("clearing the week keeps what was eaten, ticked or not", async () => {
    const t = { planned_meals: [meal(1, "2026-12-21", "dinner"), meal(2, "2026-12-23", "lunch", { cooked_at: "2026-12-23T03:00:00Z" }), meal(3, "2026-12-23", "dinner"), meal(4, "2026-12-25", "dinner")] };
    db = fakeSupabase(t);
    expect((await call(clear, { week_of: WEEK })).body).toMatchObject({ removed: 2, kept_cooked: 2 });
    expect(t.planned_meals.map((m) => m.id)).toEqual([1, 2]);
  });

  test("copying last week lands on days still to come", async () => {
    const t = { planned_meals: [meal(1, "2026-12-14", "dinner"), meal(2, "2026-12-18", "dinner"), meal(3, "2026-12-22", "lunch")], lunch_locations: [] };
    db = fakeSupabase(t);
    expect((await call(copy, { from_week: "2026-12-14", to_week: WEEK, mode: "replace" })).body).toMatchObject({ copied: 1, removed: 0 });
    expect(days(t.planned_meals)).toEqual(["2026-12-14", "2026-12-18", "2026-12-22", "2026-12-25"]);
  });
});
