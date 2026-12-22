import { applyFacts, factFor, stillUnrated, withFact, type Facts } from "./facts";
import { NO_STATS } from "./status";
import type { LibraryRecipe } from "./types";

const r = (id: string, o: Partial<LibraryRecipe> = {}) =>
  ({ id, title: id, rating: null, want_to_try: false, last_made: null, stats: NO_STATS, status: "new", ...o }) as LibraryRecipe;

describe("applyFacts", () => {
  let facts: Facts = withFact({}, "a", { want_to_try: true }, 1000);
  facts = withFact(facts, "b", { rating: 5 }, 1000);
  facts = withFact(facts, "c", { removed: true }, 1000);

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

  test("rating a dish does not bring back an older pin on it", () => {
    const later = withFact(facts, "a", { rating: 4 }, 2000);
    expect(factFor(later, "a", 1500)).toEqual({ rating: 4 });
    expect(factFor(later, "a", 900)).toEqual({ want_to_try: true, rating: 4 });
  });
});

test("a dish rated, skipped or deleted since the page came is not asked about", () => {
  const dishes = ["a", "b", "c", "d"].map((id) => ({ id, last: "2026-12-22" }));
  let facts: Facts = withFact({}, "a", { rating: 5 }, 1000);
  facts = withFact(facts, "b", { removed: true }, 1000);
  expect(stillUnrated(dishes, new Set(["c:2026-12-22", "d:2026-12-15"]), facts, 900).map((d) => d.id)).toEqual(["d"]);
  expect(stillUnrated(dishes, new Set(), withFact(facts, "b", { removed: false }, 1100), 900).map((d) => d.id)).toEqual(["b", "c", "d"]);
});
