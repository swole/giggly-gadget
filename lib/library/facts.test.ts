import { applyFacts, type Facts } from "./facts";
import { NO_STATS } from "./status";
import type { LibraryRecipe } from "./types";

const r = (id: string, o: Partial<LibraryRecipe> = {}) =>
  ({ id, title: id, rating: null, want_to_try: false, last_made: null, stats: NO_STATS, status: "new", ...o }) as LibraryRecipe;

describe("applyFacts", () => {
  const facts: Facts = { a: { want_to_try: true, at: 1000 }, b: { rating: 5, at: 1000 }, c: { removed: true, at: 1000 } };

  test("a page from before the tap shows the tap", () => {
    const [a, b, ...rest] = applyFacts([r("a"), r("b"), r("c")], facts, 900);
    expect(a.want_to_try).toBe(true);
    expect([b.rating, b.status]).toEqual([5, "goto"]);
    expect(rest).toEqual([]);
  });

  test("a page from after it wins, because the other phone may have changed it since", () => {
    const newer = [r("a"), r("b", { rating: 2, status: "tried" })];
    expect(applyFacts(newer, facts, 1100)).toEqual(newer);
  });
});
