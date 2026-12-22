import { copyRows } from "./copy";

const row = (planned_for: string, slot: string, recipe_id: string | null, custom_text: string | null = null) => ({
  planned_for, slot, recipe_id, custom_text, eaters: "both", position: 0, note: null,
});

describe("copyRows", () => {
  it("copies every dish of a meal, one-off lines included", () => {
    const { rows, skipped } = copyRows([row("2026-12-21", "dinner", "soup"), row("2026-12-21", "dinner", "greens"), row("2026-12-21", "dinner", null, "White rice")], [], 7, "fill_empty");
    expect(rows.map((r) => r.recipe_id ?? r.custom_text)).toEqual(["soup", "greens", "White rice"]);
    expect(rows.every((r) => r.planned_for === "2026-12-28")).toBe(true);
    expect(skipped).toBe(0);
  });
  it("leaves a meal alone when something is already planned for it", () => {
    const { rows, skipped } = copyRows([row("2026-12-21", "dinner", "soup"), row("2026-12-21", "lunch", "salad")], [row("2026-12-28", "dinner", "pizza")], 7, "fill_empty");
    expect(rows.map((r) => r.recipe_id)).toEqual(["salad"]);
    expect(skipped).toBe(1);
  });
  it("never adds the same dish to a meal twice", () => {
    expect(copyRows([row("2026-12-21", "dinner", "soup"), row("2026-12-21", "dinner", "soup")], [], 7, "replace").rows).toHaveLength(1);
  });
});
