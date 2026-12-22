import { cookView } from "./cook-view";
import type { LibraryRecipe } from "./types";

test("nothing the household thinks of a dish reaches the cook", () => {
  const about = {
    id: "1", title: "Pancake", image_url: null, cuisine: "Korean", meal_type: "Dinner", prep_min: 5, cook_min: 10, servings: 2,
    difficulty: "Easy", source_url: "https://x.test/a", ingredients: ["flour"],
  };
  const r = {
    ...about,
    tags: ["Lydia", "Quick"],
    last_made: "2026-12-01",
    want_to_try: true,
    source: "Johnny",
    rating: 4.5,
    stats: { times: 3, eaten: 2, last: "2026-12-01", next: "2026-12-24" },
    status: "goto",
  } as LibraryRecipe;
  // Everything is listed, so a field added to the recipe has to be decided on here.
  expect(cookView(r)).toEqual({
    ...about,
    tags: ["Quick"],
    last_made: null,
    want_to_try: false,
    source: null,
    rating: null,
    stats: { times: 0, eaten: 0, last: null, next: null },
    status: "tried",
  });
});
