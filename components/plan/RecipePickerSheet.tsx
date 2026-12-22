"use client";

// Add a dish to one meal. Type to search everything; otherwise pick one short list.

import { useMemo, useState } from "react";
import type { Slot } from "@/lib/plan/types";
import { SLOT_LABEL, SLOT_MEAL_TYPES } from "@/lib/plan/types";
import { suggestPairings } from "@/lib/plan/pairing";
import { formatDayLong } from "@/lib/week";
import { searchRecipes, searchWords } from "@/lib/library/search";
import { minutesOf, type LibraryRecipe } from "@/lib/library/types";
import { mealLabel } from "@/lib/plan/travel";
import { DishStatus } from "@/components/library/DishStatus";
import { Plate } from "@/components/ui/Plate";
import { Sheet } from "@/components/ui/Sheet";
import { NoteIcon, PinIcon, PlusIcon, SearchIcon } from "@/components/icons";

export type LeftoverCandidate = { id: number; recipe_id: string; planned_for: string; slot: Slot; title: string };
export type PickedDish = { recipe_id: string; leftover_of?: number } | { custom_text: string };

type List = "pairs" | "slot" | "goto" | "new" | "all" | "leftovers";

// One-off lines the household adds again and again ("White rice"), remembered on this phone.
const LINES_KEY = "gg-recent-customs-v1";
function recentLines(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(LINES_KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
}
function rememberLine(text: string) {
  try {
    localStorage.setItem(LINES_KEY, JSON.stringify([text, ...recentLines().filter((x) => x.toLowerCase() !== text.toLowerCase())].slice(0, 8)));
  } catch {
    /* private mode: the line is still added */
  }
}

const rank = (r: LibraryRecipe) => (r.want_to_try ? 0 : r.status === "goto" ? 1 : r.status === "tried" ? 2 : 3);

export function RecipePickerSheet({
  day,
  slot,
  recipes,
  onPlan,
  leftoverCandidates,
  pairWith,
  onAdd,
  onClose,
}: {
  day: string;
  slot: Slot;
  recipes: LibraryRecipe[];
  /** Recipes already somewhere on this week. */
  onPlan: Set<string>;
  leftoverCandidates: LeftoverCandidate[];
  /** Mains already in this meal: the sheet opens on what goes with them. */
  pairWith: LibraryRecipe[];
  /** Resolves to whether it was saved. */
  onAdd: (dish: PickedDish) => Promise<boolean>;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<List>(pairWith.length > 0 ? "pairs" : "slot");
  const [lines] = useState(recentLines);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const searching = searchWords(q).length > 0;
  const typed = q.trim().slice(0, 80);
  const meal = SLOT_LABEL[slot].toLowerCase();

  const lists: [List, string][] = [
    ...(pairWith.length > 0 ? [["pairs", "Goes with it"] as [List, string]] : []),
    ["slot", `For ${meal}`],
    ["goto", "Go-tos"],
    ["new", "Never tried"],
    ...(leftoverCandidates.length > 0 ? [["leftovers", "Leftovers"] as [List, string]] : []),
    ["all", "All"],
  ];

  const rows = useMemo((): { item: LibraryRecipe; via: string | null }[] => {
    if (searching) return searchRecipes(recipes, q);
    if (list === "pairs") {
      const byId = new Map(recipes.map((r) => [r.id, r]));
      return suggestPairings(pairWith, recipes).map((s) => ({ item: byId.get(s.recipe.id)!, via: null }));
    }
    const pool =
      list === "slot"
        ? recipes.filter((r) => r.meal_type && SLOT_MEAL_TYPES[slot].includes(r.meal_type))
        : list === "all"
          ? recipes
          : recipes.filter((r) => r.status === list);
    const sorted = pool.slice().sort((a, b) => (list === "all" ? 0 : rank(a) - rank(b) || b.stats.times - a.stats.times) || a.title.localeCompare(b.title));
    return sorted.map((item) => ({ item, via: null }));
  }, [recipes, q, searching, list, slot, pairWith]);

  async function add(key: string, dish: PickedDish) {
    if (busy) return;
    setBusy(key);
    setError(null);
    const ok = await onAdd(dish);
    setBusy(null);
    if (!ok) return setError("It did not save. Try again.");
    if ("custom_text" in dish) rememberLine(dish.custom_text);
    onClose();
  }
  // Enter adds what was typed: the recipe with exactly that title, so its shopping still
  // lands, otherwise the words as a line of their own.
  function onEnter() {
    if (typed.length < 2) return;
    const exact = recipes.find((r) => r.title.trim().toLowerCase() === typed.toLowerCase());
    void add(exact?.id ?? "line", exact ? { recipe_id: exact.id } : { custom_text: typed });
  }

  const plus = (key: string) =>
    busy === key ? (
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand border-t-transparent" aria-label="Adding" />
    ) : (
      <PlusIcon size={22} className="text-brand" />
    );
  const row = "flex w-full items-center gap-3 rounded-2xl py-2 text-left disabled:opacity-60";

  return (
    <Sheet title={`Add to ${meal}`} sub={formatDayLong(day)} onClose={onClose}>
      <div className="sticky top-0 z-10 -mx-5 bg-card px-5 pb-2">
        <label className="relative block">
          <SearchIcon size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
          <input
            type="search"
            autoFocus={typeof window !== "undefined" && !window.matchMedia("(pointer: coarse)").matches}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              onEnter();
            }}
            enterKeyHint="done"
            placeholder="Dish, ingredient, or anything else"
            aria-label="Search recipes, or type a line of your own"
            className="field h-12 pl-11 [&::-webkit-search-cancel-button]:hidden"
          />
        </label>
        {!searching && (
          <div className="scrollbar-none -mx-5 mt-2.5 flex gap-2 overflow-x-auto px-5" role="group" aria-label="Which dishes">
            {lists.map(([key, label]) => (
              <button key={key} className="chip-toggle shrink-0" data-on={list === key} aria-pressed={list === key} onClick={() => setList(key)}>
                {label}
              </button>
            ))}
          </div>
        )}
        {error && <p className="mt-2 text-sm text-chilli">{error}</p>}
      </div>

      {!searching && list === "pairs" && lines.length > 0 && (
        <div className="flex flex-wrap gap-2 pb-2">
          {lines.slice(0, 4).map((t) => (
            <button key={t} disabled={busy !== null} onClick={() => void add(`line:${t}`, { custom_text: t })} className="btn btn-sm btn-quiet !min-h-10 max-w-full">
              <PlusIcon size={16} className="text-brand" />
              <span className="truncate">{t}</span>
            </button>
          ))}
        </div>
      )}

      <ul className="divide-y divide-line-soft">
        {searching && typed.length >= 2 && rows.length === 0 && <li className="py-3 text-[15px] text-muted">No recipe matches.</li>}
        {!searching && list === "leftovers"
          ? leftoverCandidates.map((c) => (
              <li key={c.id}>
                <button disabled={busy !== null} onClick={() => void add(String(c.id), { recipe_id: c.recipe_id, leftover_of: c.id })} className={`${row} min-h-14`}>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-base font-semibold leading-tight text-ink">{c.title}</span>
                    <span className="text-[13px] text-muted">From {mealLabel(c.planned_for, c.slot)}. Nothing to buy.</span>
                  </span>
                  {plus(String(c.id))}
                </button>
              </li>
            ))
          : rows.map(({ item: r, via }) => {
              const min = minutesOf(r);
              const facts = [onPlan.has(r.id) ? "On this week" : null, min !== null ? `${min} min` : null, via ? `has ${via}` : r.cuisine === "Other" ? null : r.cuisine].filter(Boolean);
              return (
                <li key={r.id} className="[contain-intrinsic-size:auto_4rem] [content-visibility:auto]">
                  <button disabled={busy !== null} onClick={() => void add(r.id, { recipe_id: r.id })} className={row}>
                    <Plate src={r.image_url} status={r.status} px={48} className="w-12 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-base font-semibold leading-tight text-ink">{r.title}</span>
                      <span className="mt-0.5 flex items-center gap-1 text-[13px] text-muted">
                        {r.want_to_try && <PinIcon size={13} className="shrink-0 text-brand" />}
                        <span className="truncate">{facts.join(", ")}</span>
                      </span>
                    </span>
                    <DishStatus r={r} />
                    {plus(r.id)}
                  </button>
                </li>
              );
            })}
        {typed.length >= 2 && (
          <li>
            <button disabled={busy !== null} onClick={() => void add("line", { custom_text: typed })} className={row}>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-well text-muted">
                <NoteIcon size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-base font-semibold leading-tight text-ink">Add “{typed}”</span>
                <span className="text-[13px] text-muted">A line for the cook, with no recipe or shopping</span>
              </span>
              {plus("line")}
            </button>
          </li>
        )}
      </ul>
    </Sheet>
  );
}
