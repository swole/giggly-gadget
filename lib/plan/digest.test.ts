import { weekDigest } from "./digest";
import type { PlannedMeal } from "./types";

const meal = (o: Partial<PlannedMeal>): PlannedMeal => ({
  id: 1, recipe_id: "a", custom_text: null, planned_for: "2026-12-21", week_of: "2026-12-21", slot: "dinner", eaters: "both", position: 0,
  note: null, planned_servings: null, added_by: null, added_at: "", cooked_at: null, cooked_by: null, leftover_of: null, ...o,
});
const byId = { a: { title: "ABC Soup" }, b: { title: "Kailan" } };

describe("weekDigest", () => {
  it("carries every note, named when the meal has several dishes", () => {
    const text = weekDigest("2026-12-21", [meal({ note: "use pork ribs" }), meal({ id: 2, recipe_id: "b", position: 1 })], byId);
    expect(text).toContain("Dinner: ABC Soup + Kailan");
    expect(text).toContain("Note, ABC Soup: use pork ribs");
  });
  it("says who eats when it is not both, and skips empty days", () => {
    const text = weekDigest("2026-12-21", [meal({ slot: "lunch", eaters: "johnny", planned_for: "2026-12-24" })], byId);
    expect(text).toBe("*Meals for 21 – 27 Dec*\n\n*Thursday 24 Dec*\nLunch: ABC Soup (Johnny only)");
  });
  it("reads one-off lines and packed lunches", () => {
    const text = weekDigest(
      "2026-12-21",
      [meal({ slot: "lunch", recipe_id: null, custom_text: "White rice" })],
      byId,
      [{ planned_for: "2026-12-21", person: "lydia", location: "office", updated_by: null, updated_at: "" }],
    );
    expect(text).toContain("Lunch: White rice");
    expect(text).toContain("Pack Lydia's lunch for the office");
  });
});
