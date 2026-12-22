import { editDistance, normalizeSearch, searchRecipes, searchWords } from "./search";

const r = (title: string, extra: { cuisine?: string; tags?: string[]; ingredients?: string[] } = {}) => ({
  title,
  cuisine: extra.cuisine ?? null,
  tags: extra.tags ?? [],
  ingredients: extra.ingredients ?? [],
});

const LIB = [
  r("Broccoli & Prawn Stir-Fry", { cuisine: "Chinese", ingredients: ["prawns", "broccoli", "oyster sauce"] }),
  r("Crispy Roasted Broccolini", { cuisine: "American", ingredients: ["broccolini", "olive oil"] }),
  r("Crisp-Skin Salmon with Charred Lime", { cuisine: "American", ingredients: ["salmon fillet", "lime"] }),
  r("Kimchi Fried Rice", { cuisine: "Korean", tags: ["Quick"], ingredients: ["kimchi", "rice", "egg"] }),
  r("Dubu-jorim", { cuisine: "Korean", ingredients: ["firm tofu", "gochugaru"] }),
  r("Crème Brûlée", { cuisine: "French", ingredients: ["cream", "egg yolk"] }),
  r("Pork Tomato Potato Soup", { cuisine: "Chinese", ingredients: ["pork ribs", "tomato", "corn"] }),
];
const titles = (q: string) => searchRecipes(LIB, q).map((h) => h.item.title);

describe("searchRecipes", () => {
  it("finds by title whatever the punctuation or accents", () => {
    expect(titles("crisp skin")[0]).toBe("Crisp-Skin Salmon with Charred Lime");
    expect(titles("CRISP-SKIN")[0]).toBe("Crisp-Skin Salmon with Charred Lime");
    expect(titles("creme brulee")).toEqual(["Crème Brûlée"]);
  });

  it("finds by ingredient and says which one", () => {
    const hits = searchRecipes(LIB, "tofu");
    expect(hits.map((h) => h.item.title)).toEqual(["Dubu-jorim"]);
    expect(hits[0].via).toBe("firm tofu");
  });

  it("does not explain a hit the title already explains", () => {
    expect(searchRecipes(LIB, "salmon")[0].via).toBeNull();
  });

  it("needs every word, across title, cuisine and tags", () => {
    expect(titles("korean quick")).toEqual(["Kimchi Fried Rice"]);
    expect(titles("korean salmon")).toEqual([]);
  });

  it("forgives small typos", () => {
    expect(titles("brocoli")).toEqual(expect.arrayContaining(["Broccoli & Prawn Stir-Fry"]));
    expect(titles("samlon")).toEqual(["Crisp-Skin Salmon with Charred Lime"]);
    expect(titles("kimchee")).toEqual(["Kimchi Fried Rice"]);
  });

  it("keeps typo guesses out when something matched as typed", () => {
    expect(titles("corn")).toEqual(["Pork Tomato Potato Soup"]);
  });

  it("never guesses on very short words", () => {
    expect(titles("eg")).toEqual(expect.arrayContaining(["Kimchi Fried Rice"]));
    expect(titles("xyz")).toEqual([]);
  });

  it("puts title matches above ingredient matches", () => {
    expect(titles("broccoli")[0]).toBe("Broccoli & Prawn Stir-Fry");
    expect(titles("pork")[0]).toBe("Pork Tomato Potato Soup");
  });

  it("returns everything, in order, for an empty query", () => {
    expect(titles("  - ")).toEqual(LIB.map((x) => x.title));
  });
});

describe("helpers", () => {
  it("normalises and splits", () => {
    expect(normalizeSearch("  Crème—Brûlée! ")).toBe("creme brulee");
    expect(searchWords("a-b  c")).toEqual(["a", "b", "c"]);
  });
  it("counts a swap as one slip and gives up past the limit", () => {
    expect(editDistance("samlon", "salmon", 1)).toBe(1);
    expect(editDistance("pork", "salmon", 2)).toBe(3);
  });
});

describe("plan picker cases", () => {
  const PICKER = [
    r("Crisp-Skin Salmon with Charred Lime", { cuisine: "Other", tags: ["Heart Healthy", "Quick", "Date Night"] }),
    r("Smoky Garlic Black Beans", { cuisine: "Mexican", tags: ["Vegan", "Heart Healthy", "Quick"] }),
  ];
  const found = (q: string) => searchRecipes(PICKER, q).map((h) => h.item.title);

  it("takes words in any order", () => {
    expect(found("lime salmon")).toEqual(["Crisp-Skin Salmon with Charred Lime"]);
    expect(found("salmon beans")).toEqual([]);
  });
  it("treats cuisine and tags as searchable text", () => {
    expect(found("mexican")).toEqual(["Smoky Garlic Black Beans"]);
    expect(found("vegan quick")).toEqual(["Smoky Garlic Black Beans"]);
  });
});

describe("plurals and other scripts", () => {
  const dish = (title: string, ingredients: string[] = []) => ({ title, cuisine: null, tags: null, ingredients });
  const kitchen = [dish("Tomato Egg Stir-Fry", ["egg", "tomato"]), dish("Fried Rice", ["eggs", "rice"]), dish("Prawn Noodle Soup", ["prawn"]), dish("Pea Soup", ["pea"]), dish("\u9ebb\u5a46\u8c46\u8150 Mapo Tofu", ["tofu"])];
  const found = (q: string) => searchRecipes(kitchen, q).map((h) => h.item.title);
  test("one egg or several is the same search", () => {
    expect(found("eggs").sort()).toEqual(found("egg").sort());
    expect(found("eggs")).toHaveLength(2);
    expect(found("prawns")).toEqual(["Prawn Noodle Soup"]);
    expect(found("tomatoes")).toEqual(["Tomato Egg Stir-Fry"]);
    const more = [dish("Chilli Crisp Tofu"), dish("Oat Cookie"), dish("Fish with Olive")];
    expect(["chillies", "cookies", "olives"].map((q) => searchRecipes(more, q)[0]?.item.title)).toEqual(more.map((d) => d.title));
  });
  test("Chinese characters search too, and nonsense in any script finds nothing", () => {
    expect(found("\u8c46\u8150")).toEqual(["\u9ebb\u5a46\u8c46\u8150 Mapo Tofu"]);
    expect(found("\u725b")).toEqual([]);
  });
});
