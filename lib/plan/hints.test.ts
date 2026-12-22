import { prepHints, proteinSplit } from "./hints";

describe("prepHints", () => {
  test("overnight jobs count, short soaks and marinades do not", () => {
    const md = `## Instructions
1. Marinate the fish slices in the egg white for 15 minutes. This is what keeps them silky.
2. Soak the dried shiitake in hot water for 20 minutes. Keep the water.
3. Soak the ribs in a bowl of cold water for 1 hour.
4. Lid on, fridge overnight. At least 6 hours.`;
    expect(prepHints(md)).toEqual(["Lid on, fridge overnight."]);
  });
  test("four hours or more in a marinade or the fridge is a job for tonight", () => {
    expect(prepHints("1. Brine the chicken for 4 hours.")).toEqual(["Brine the chicken for 4 hours."]);
    expect(prepHints("1. Brine the chicken for 2 hours.")).toEqual([]);
    expect(prepHints("5. **Marinate** — submerge eggs, refrigerate 4+ hours (overnight is best).")).toEqual(["Marinate, submerge eggs, refrigerate 4+ hours (overnight is best)."]);
    expect(prepHints("1. **Cold proof** — refrigerate overnight (8-12 hours).")).toEqual(["Cold proof, refrigerate overnight (8-12 hours)."]);
  });
  test("the night before counts whatever the verb, and so do days, 8h and frozen things", () => {
    for (const s of [
      "Take the pork ribs out of the freezer the night before.",
      "Salt the chicken the night before and leave it uncovered.",
      "Cover and leave overnight.",
      "If frozen, defrost the salmon first.",
      "Marinate the ribs overnight, the flavour is better.",
      "Marinate for 1 day.",
      "Soak the chickpeas for 8h.",
      "Soak the chickpeas for eight to ten hours.",
    ])
      expect(prepHints(`1. ${s}`)).toEqual([s]);
  });
  test("how long it keeps is not a job", () => {
    for (const s of ["Storage: up to 5 days in the fridge.", "Fridge 4 days, freezer 3 months.", "It keeps overnight in the fridge.", "Make up to 1 day in advance and keep chilled.", "Cook from frozen, no need to defrost."])
      expect(prepHints(`1. ${s}`)).toEqual([]);
  });
  test("chilli is an ingredient, chilling is a job", () => {
    expect(prepHints("1. Slow cook the beef with the dried chillies for 6 hours.\n2. Simmer with the chilli for 5 hours.")).toEqual([]);
    for (const s of ["Chill for 6 hours.", "Leave it chilling for 5 hours.", "Keep it chilled for 8 hours."]) expect(prepHints(`1. ${s}`)).toEqual([s]);
  });
  test("Sunday batch jobs count; same-day pressing does not", () => {
    expect(prepHints("1. NAMUL, make this on Sunday. Blanch the spinach.\n2. Press the tofu, cube it and sear it.")).toEqual(["NAMUL, make this on Sunday."]);
  });
  test("long simmers, shopping advice, praise and links are not prep", () => {
    expect(prepHints("1. Simmer for at least 5 hours until tender.\n2. Bring the sauce to a simmer.")).toEqual([]);
    expect(prepHints("> Frozen fish and prawns from the shop are often soaked in salt water overnight.")).toEqual([]);
    expect(prepHints("The soup gets better overnight, so making extra is always a good call.")).toEqual([]);
    expect(prepHints("Source: [oats](https://example.com/make-overnight-oats/)")).toEqual([]);
  });
  test("ingredient lines count when they are shoppable and need the night", () => {
    expect(prepHints(null, ["- shiitake water, 250 ml, from soaking overnight", "- 4 dried shiitake, soaked overnight", "300 g frozen prawns, thawed", "2 carrots, diced"])).toEqual([
      "4 dried shiitake, soaked overnight",
      "300 g frozen prawns, thawed",
    ]);
  });
  test("nothing when there is nothing, and long lines end on a word", () => {
    expect(prepHints(null)).toEqual([]);
    expect(prepHints("1. Heat the oil.\n2. Fry the egg.")).toEqual([]);
    const h = prepHints("1. Marinate overnight " + "with garlic ".repeat(30));
    expect(h[0].length).toBeLessThanOrEqual(160);
    expect(h[0]).toMatch(/\w…$/);
  });
});

describe("proteinSplit", () => {
  test("parses the household note", () => {
    expect(proteinSplit("…vegetables equal). Protein 42 g / 28 g.\n**Watch:** …")).toEqual({ j: 42, l: 28 });
  });
  test("null when absent", () => {
    expect(proteinSplit("no numbers here")).toBeNull();
    expect(proteinSplit(null)).toBeNull();
  });
});
