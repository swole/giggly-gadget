import { NO_STATS, planStats, statusOf, timesLabel, type PlanEntry } from "./status";

const e = (recipe_id: string | null, planned_for: string, extra: Partial<PlanEntry> = {}): PlanEntry => ({
  recipe_id,
  planned_for,
  leftover_of: null,
  cooked_at: null,
  ...extra,
});
const TODAY = "2026-12-22";

describe("planStats", () => {
  it("counts every plan entry and splits past from upcoming", () => {
    const s = planStats([e("a", "2026-12-01"), e("a", "2026-12-15"), e("a", "2026-12-24"), e("a", "2026-12-23")], TODAY).a;
    expect(s).toEqual({ times: 4, eaten: 2, last: "2026-12-15", next: "2026-12-23" });
  });

  it("leaves out leftovers and one-offs", () => {
    const s = planStats([e("a", "2026-12-01"), e("a", "2026-12-02", { leftover_of: 7 }), e(null, "2026-12-02")], TODAY);
    expect(Object.keys(s)).toEqual(["a"]);
    expect(s.a.times).toBe(1);
  });

  it("today is still ahead until the meal is marked cooked", () => {
    expect(planStats([e("a", TODAY)], TODAY).a).toEqual({ times: 1, eaten: 0, last: null, next: TODAY });
    expect(planStats([e("a", TODAY, { cooked_at: "2026-12-22T04:00:00Z" })], TODAY).a).toEqual({ times: 1, eaten: 1, last: TODAY, next: null });
  });
});

describe("statusOf", () => {
  const stats = (eaten: number, times = eaten) => ({ ...NO_STATS, eaten, times });

  it("is never tried until its first day has passed", () => {
    expect(statusOf({ rating: null }, NO_STATS)).toBe("new");
    expect(statusOf({ rating: null }, stats(0, 1))).toBe("new");
    expect(statusOf({ rating: null }, stats(1))).toBe("tried");
  });

  it("a cook logged outside the plan counts as tried", () => {
    expect(statusOf({ rating: null, last_made: "2026-11-02" }, NO_STATS)).toBe("tried");
  });

  it("a rating decides before the count does", () => {
    expect(statusOf({ rating: 4 }, NO_STATS)).toBe("goto");
    expect(statusOf({ rating: 3.5 }, stats(9))).toBe("tried");
  });

  it("three times on the table makes an unrated dish a go-to", () => {
    expect(statusOf({ rating: null }, stats(2))).toBe("tried");
    expect(statusOf({ rating: null }, stats(3))).toBe("goto");
  });
});

describe("timesLabel", () => {
  it("reads as words", () => {
    expect(timesLabel(0)).toBeNull();
    expect(timesLabel(1)).toBe("Planned once");
    expect(timesLabel(2)).toBe("Planned twice");
    expect(timesLabel(11)).toBe("Planned 11 times");
  });
});
