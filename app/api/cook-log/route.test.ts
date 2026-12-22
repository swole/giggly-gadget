import { NextRequest } from "next/server";
import { fakeSupabase } from "@/lib/test/fake-supabase";

let db: ReturnType<typeof fakeSupabase>;
jest.mock("@/lib/supabase/server", () => ({ supabaseAdmin: () => db }));
jest.mock("@/lib/cache-tags", () => ({ bustPlan: jest.fn(), bustRecipes: jest.fn() }));

import { POST } from "./route";

const RECIPE = "11111111-1111-4111-8111-111111111111";
const send = (body: object) =>
  POST(new NextRequest("http://x.test/api/cook-log", { method: "POST", headers: { cookie: "gg_role=helper" }, body: JSON.stringify({ recipe_id: RECIPE, planned_meal_id: 7, ...body }) }));

function kitchen(cooked_at: string | null, log: { id: number; cooked_at: string }[], failing = {}) {
  const tables = {
    planned_meals: [{ id: 7, recipe_id: RECIPE, cooked_at, cooked_by: cooked_at ? "Shallaine" : null }],
    cook_log: log.map((l) => ({ ...l, recipe_id: RECIPE })),
    recipes: [{ id: RECIPE, last_made: log.length ? log[log.length - 1].cooked_at.slice(0, 10) : null }],
  };
  db = fakeSupabase(tables, failing);
  return tables;
}
const OLD = { id: 1, cooked_at: "2026-11-02T10:00:00.000Z" };

describe("cook-log", () => {
  test("cooking stamps the meal and logs it once, however often it is sent", async () => {
    const t = kitchen(null, [OLD]);
    expect((await send({})).status).toBe(200);
    expect((await send({})).status).toBe(200);
    expect(t.cook_log).toHaveLength(2);
    expect(t.planned_meals[0]).toMatchObject({ cooked_by: "Shallaine", cooked_at: expect.any(String) });
  });

  test("taking it back removes this meal's cook and leaves the older one", async () => {
    const t = kitchen(null, [OLD]);
    await send({});
    await send({ undo: true });
    expect(t.cook_log.map((l) => l.id)).toEqual([1]);
    expect(t.planned_meals[0].cooked_at).toBeNull();
    expect(t.recipes[0].last_made).toBe("2026-11-02");
  });

  test("taking back a meal that is not cooked never touches an older cook", async () => {
    const t = kitchen(null, [OLD]);
    expect((await send({ undo: true })).status).toBe(200);
    expect(t.cook_log).toHaveLength(1);
  });

  test("a meal stamped before its log row was written still finds it", async () => {
    const t = kitchen("2026-12-20T10:00:00.000Z", [OLD, { id: 2, cooked_at: "2026-12-20T10:00:00.412Z" }]);
    await send({ undo: true });
    expect(t.cook_log.map((l) => l.id)).toEqual([1]);
  });

  test("when the plan cannot be read nothing is guessed", async () => {
    const t = kitchen("2026-12-20T10:00:00.000Z", [OLD], { planned_meals: "select" });
    expect((await send({})).status).toBe(500);
    expect((await send({ undo: true })).status).toBe(500);
    expect(t.cook_log).toHaveLength(1);
  });

  test("a log that fails to save leaves the meal uncooked, so it can be tapped again", async () => {
    const t = kitchen(null, [OLD], { cook_log: "insert" });
    expect((await send({})).status).toBe(500);
    expect(t.planned_meals[0].cooked_at).toBeNull();
  });
});
