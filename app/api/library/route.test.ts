import { NextRequest } from "next/server";
import type { LibraryAnswer } from "./route";

const DISH = { id: "a", title: "Laksa", rating: 4.5, want_to_try: true, last_made: "2026-12-01", source: "Johnny", tags: ["Lydia", "Spicy"], status: "goto", stats: { times: 6, eaten: 5, last: "2026-12-01", next: null }, ingredients: [] };
jest.mock("@/lib/library/queries", () => ({ listLibrary: async () => [DISH] }));

import { GET } from "./route";

const ask = async (role?: string) => (await (await GET(new NextRequest("http://x.test/api/library", role ? { headers: { cookie: `gg_role=${role}` } } : undefined))).json()) as LibraryAnswer;

describe("GET /api/library", () => {
  test("the planners get the whole recipe", async () => {
    for (const role of ["johnny", "lydia"]) expect((await ask(role)).recipes).toEqual([DISH]);
  });
  test("the helper, and a browser where nobody is picked, get no ratings, pins, source or history", async () => {
    for (const role of ["helper", "someone", undefined]) {
      const [r] = (await ask(role)).recipes;
      expect(r.title).toBe("Laksa");
      expect([r.rating, r.want_to_try, r.last_made]).toEqual([null, false, null]);
      expect(JSON.stringify(r)).not.toMatch(/Johnny|Lydia|4\.5|2026-12-01/);
    }
  });
});
