import type { SupabaseClient } from "@supabase/supabase-js";
import { fakeSupabase } from "@/lib/test/fake-supabase";
import { countShop } from "./next-shop";

const as = (db: ReturnType<typeof fakeSupabase>) => db as unknown as SupabaseClient;

describe("countShop", () => {
  const tables = {
    planned_meals: [{ week_of: "2026-12-28" }, { week_of: "2026-12-28" }, { week_of: "2026-12-21" }],
    grocery_list: [{ week_of: "2026-12-28", staple: false }, { week_of: "2026-12-28", staple: true }],
  };
  test("counts that week's dishes and what is to buy, staples left out", async () => {
    expect(await countShop(as(fakeSupabase(tables)), "2026-12-28")).toEqual({ week: "2026-12-28", meals: 2, items: 1 });
    expect(await countShop(as(fakeSupabase({ planned_meals: [], grocery_list: [] })), "2026-12-28")).toEqual({ week: "2026-12-28", meals: 0, items: 0 });
  });
  test("a count that fails is no answer, never a zero", async () => {
    expect(await countShop(as(fakeSupabase(tables, { planned_meals: "select" })), "2026-12-28")).toBeNull();
  });
});
