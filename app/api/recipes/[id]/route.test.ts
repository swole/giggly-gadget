import { NextRequest } from "next/server";
import { fakeSupabase } from "@/lib/test/fake-supabase";

let db: ReturnType<typeof fakeSupabase>;
const update = jest.fn(async () => ({}));
jest.mock("@/lib/supabase/server", () => ({ supabaseAdmin: () => db }));
jest.mock("@/lib/cache-tags", () => ({ bustPlan: jest.fn(), bustRecipes: jest.fn() }));
jest.mock("@/lib/notion", () => ({ notionClient: () => ({ pages: { update } }) }));
jest.mock("@/lib/notion-sync", () => ({ syncRecipePage: jest.fn() }));

import { DELETE } from "./route";

const ID = "11111111-1111-4111-8111-111111111111";
const del = (role = "johnny") => DELETE(new NextRequest(`http://x.test/api/recipes/${ID}`, { method: "DELETE", headers: { cookie: `gg_role=${role}` } }), { params: Promise.resolve({ id: ID }) });
const house = (more: Record<string, Record<string, unknown>[]> = {}) => {
  const t = { recipes: [{ id: ID }], planned_meals: [], cook_log: [], ...more };
  db = fakeSupabase(t);
  return t;
};

beforeEach(() => update.mockClear());

describe("Not for us", () => {
  test("an untried dish goes to the Notion trash and leaves the app", async () => {
    const t = house();
    expect((await del()).status).toBe(200);
    expect(update).toHaveBeenCalledWith({ page_id: ID, in_trash: true });
    expect(t.recipes).toHaveLength(0);
  });

  test("a dish with a past stays, because its history would go with it", async () => {
    for (const table of ["planned_meals", "cook_log"]) {
      const t = house({ [table]: [{ id: 1, recipe_id: ID }] });
      expect((await del()).status).toBe(409);
      expect(t.recipes).toHaveLength(1);
    }
    expect(update).not.toHaveBeenCalled();
  });

  test("a second tap on a dish already gone is fine", async () => {
    house({ recipes: [] });
    expect((await del()).status).toBe(200);
    expect(update).not.toHaveBeenCalled();
  });

  test("the cook cannot remove dishes", async () => {
    const t = house();
    expect((await del("helper")).status).toBe(403);
    expect(t.recipes).toHaveLength(1);
  });
});
