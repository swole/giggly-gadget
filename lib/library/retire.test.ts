import type { SupabaseClient } from "@supabase/supabase-js";
import { fakeSupabase } from "@/lib/test/fake-supabase";
import { retireRecipe } from "./remove";

const TODAY = "2026-12-23";
const meal = (id: number, planned_for: string, more = {}) => ({ id, recipe_id: "a", custom_text: null, planned_for, cooked_at: null, leftover_of: null, ...more });
const dish = { id: "a", title: "Laksa" };
type Fake = ReturnType<typeof fakeSupabase>;
/** The same database, with one step replaced. */
const but = (db: Fake, table: string, step: string, run: () => unknown) =>
  ({
    from(t: string) {
      const q = db.from(t) as unknown as Record<string, unknown>;
      return t === table ? { ...q, [step]: run } : q;
    },
  }) as unknown as SupabaseClient;
const failing = (message: string) => () => {
  const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { message } }).then(ok) };
  for (const k of ["eq", "in", "select", "is"]) q[k] = () => q;
  return q;
};

test("a row that is gone although its answer was lost counts as gone", async () => {
  const t = { recipes: [{ ...dish }], planned_meals: [meal(1, "2026-12-01"), meal(2, "2026-12-25")] as Record<string, unknown>[] };
  const db = fakeSupabase(t);
  const supa = but(db, "recipes", "delete", () => {
    t.recipes.length = 0;
    return failing("fetch failed")();
  });
  expect(await retireRecipe(supa, dish, TODAY)).toEqual({ weeks: ["2026-12-21"], error: null });
  expect(t.planned_meals).toEqual([expect.objectContaining({ id: 1, recipe_id: null, custom_text: "Laksa" })]);
});

test("a meal ticked as cooked in the same moment does not stop the others going back", async () => {
  const t = { recipes: [{ ...dish }], planned_meals: [meal(1, "2026-12-24"), meal(2, "2026-12-25")] as Record<string, unknown>[] };
  const db = fakeSupabase(t);
  let first = true;
  const supa = {
    from(table: string) {
      const q = db.from(table) as unknown as Record<string, unknown>;
      if (table !== "planned_meals") return q;
      return {
        ...q,
        delete: () => {
          if (first) t.planned_meals[0].cooked_at = "2026-12-23T10:00:00Z";
          first = false;
          return (q.delete as () => unknown)();
        },
        update: failing("no"),
      };
    },
  } as unknown as SupabaseClient;
  expect(await retireRecipe(supa, dish, TODAY)).toEqual({ weeks: [], error: "no" });
  expect(t.planned_meals.map((m) => [m.id, m.recipe_id]).sort()).toEqual([[1, "a"], [2, "a"]]);
});

test("meals that cannot be put back are said out loud", async () => {
  const t = { recipes: [{ ...dish }], planned_meals: [meal(1, "2026-12-25")] as Record<string, unknown>[] };
  const supa = but(fakeSupabase(t, { recipes: "delete" }), "planned_meals", "upsert", failing("down"));
  expect((await retireRecipe(supa, dish, TODAY)).error).toBe("recipes delete failed. Some of its meals could not be put back on the plan: down");
});
