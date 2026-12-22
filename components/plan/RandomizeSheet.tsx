"use client";

// The dice. Opens for the week, a day or one mealtime, takes a theme, says how much the
// theme can fill, then rolls. "Roll again" re-rolls only what the last roll placed, so a
// bad draw is one tap from a fresh one; hand-picked and cooked meals are never touched.

import { useMemo, useState } from "react";
import type { PlannedMeal, Slot } from "@/lib/plan/types";
import { SLOT_LABEL } from "@/lib/plan/types";
import { filterPool, ROLL_SLOT_MEAL_TYPES, type RollFilters } from "@/lib/plan/randomize";
import { mealLabel } from "@/lib/plan/travel";
import { formatDayLong, formatWeekRange, weekDates } from "@/lib/week";
import type { LibraryRecipe } from "@/lib/library/types";
import { cuisineCounts } from "@/lib/library/shelves";
import { DishStatus } from "@/components/library/DishStatus";
import { Plate } from "@/components/ui/Plate";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { Die } from "./Die";

export type RollScope = { kind: "week" } | { kind: "day"; day: string } | { kind: "slot"; day: string; slot: Slot };

// v2: the themes changed on 22 Dec 2026, and an old saved one would empty the pool unseen.
const THEME_KEY = "gg-roll-theme-v2";
const ROLL_SLOTS: Slot[] = ["breakfast", "lunch", "dinner"];

export function loadSavedTheme(): RollFilters {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    return raw ? (JSON.parse(raw) as RollFilters) : {};
  } catch {
    return {};
  }
}

function saveTheme(f: RollFilters) {
  try {
    localStorage.setItem(THEME_KEY, JSON.stringify(f));
  } catch {
    /* private mode: the roll still works */
  }
}

type Themes = [label: string, on: (f: RollFilters) => boolean, toggle: (f: RollFilters) => Partial<RollFilters>][];
const THEMES: Themes = [
  ["Go-tos", (f) => f.status === "goto", (f) => ({ status: f.status === "goto" ? null : "goto" })],
  ["Never tried", (f) => f.status === "new", (f) => ({ status: f.status === "new" ? null : "new" })],
  ["Pinned to try", (f) => !!f.wantToTry, (f) => ({ wantToTry: !f.wantToTry })],
  ["Heart healthy", (f) => !!f.healthy, (f) => ({ healthy: !f.healthy })],
  ["30 minutes or less", (f) => !!f.quick, (f) => ({ quick: !f.quick })],
  ["Lydia’s picks", (f) => f.source === "Lydia", (f) => ({ source: f.source === "Lydia" ? null : "Lydia" })],
];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function RandomizeSheet({
  scope,
  weekOf,
  today,
  meals,
  recipes,
  onDone,
  onClose,
}: {
  scope: RollScope;
  weekOf: string;
  today: string;
  meals: PlannedMeal[];
  recipes: LibraryRecipe[];
  onDone: () => void;
  onClose: () => void;
}) {
  const [filters, setFilters] = useState<RollFilters>(loadSavedTheme);
  const [mode, setMode] = useState<"fill_empty" | "replace">("fill_empty");
  const [sunday, setSunday] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placed, setPlaced] = useState<{ meals: PlannedMeal[]; unfilled: number } | null>(null);
  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);

  // Days already gone are the record of what was eaten, so a roll starts from today.
  const days = (scope.kind === "week" ? weekDates(weekOf).slice(0, sunday ? 7 : 6) : [scope.day]).filter((d) => d >= today);
  const slots = scope.kind === "slot" ? [scope.slot] : ROLL_SLOTS;

  // What this roll can touch: a mealtime with something cooked in it stays as it is.
  const cells: { slot: Slot; losing: number }[] = [];
  for (const d of days)
    for (const slot of slots) {
      const here = meals.filter((m) => m.planned_for === d && m.slot === slot);
      if (here.length === 0) cells.push({ slot, losing: 0 });
      else if (mode === "replace" && !here.some((m) => m.cooked_at)) cells.push({ slot, losing: here.length });
    }
  const losing = cells.reduce((n, c) => n + c.losing, 0);
  const anyPlanned = meals.some((m) => days.includes(m.planned_for) && slots.includes(m.slot) && !m.cooked_at);

  const pool = useMemo(() => filterPool(recipes, filters), [recipes, filters]);
  const fits = (s: Slot) => pool.filter((r) => r.meal_type && ROLL_SLOT_MEAL_TYPES[s].includes(r.meal_type)).length;
  const dry = [...new Set(cells.map((c) => c.slot))].filter((s) => fits(s) === 0);
  const choices = slots.reduce((n, s) => n + fits(s), 0);
  const cuisines = useMemo(() => cuisineCounts(recipes).slice(0, 8), [recipes]);

  function change(p: Partial<RollFilters>) {
    setFilters((f) => ({ ...f, ...p }));
    setPlaced(null);
    setError(null);
  }
  function toggleCuisine(c: string) {
    const cur = filters.cuisines ?? [];
    change({ cuisines: cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c] });
  }

  async function roll(again: boolean) {
    setBusy(true);
    setError(null);
    const body = {
      week_of: weekOf,
      filters,
      ...(again && placed
        ? { replace_ids: placed.meals.map((m) => m.id) }
        : { mode, ...(scope.kind === "week" ? { include_sunday: sunday } : { days }), ...(scope.kind === "slot" ? { slots } : {}) }),
    };
    try {
      const res = await fetch("/api/plan/randomize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = (await res.json().catch(() => ({}))) as { added?: PlannedMeal[]; unfilled?: unknown[]; error?: string };
      if (!res.ok || !j.added) return setError(j.error ?? "That did not work. Try again.");
      saveTheme(filters);
      setPlaced({ meals: j.added, unfilled: j.unfilled?.length ?? 0 });
      onDone();
    } catch {
      setError("No connection. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const title = scope.kind === "slot" ? `Roll ${SLOT_LABEL[scope.slot].toLowerCase()}` : scope.kind === "day" ? "Roll the day" : "Roll the week";
  const sub = scope.kind === "week" ? formatWeekRange(weekOf) : formatDayLong(scope.day);

  if (placed && placed.meals.length > 0)
    return (
      <Sheet
        title={placed.meals.length === 1 ? "Here it is" : `${placed.meals.length} dishes, on the plan`}
        sub={sub}
        onClose={onClose}
        footer={
          <div className="flex gap-3">
            <button className="btn btn-quiet flex-1" disabled={busy} onClick={() => void roll(true)}>
              <Die size={18} className={busy ? "animate-dice" : ""} /> Roll again
            </button>
            <button className="btn btn-primary flex-1" onClick={onClose}>
              Keep {placed.meals.length === 1 ? "it" : "them"}
            </button>
          </div>
        }
      >
        <ul key={placed.meals[0].id} className="divide-y divide-line-soft">
          {placed.meals.map((m, i) => {
            const r = byId.get(m.recipe_id ?? "");
            return (
              <li key={m.id} className="animate-scan-in flex items-center gap-3 py-2" style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}>
                <Plate src={r?.image_url} status={r?.status} px={52} className="w-13 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-base font-semibold leading-tight text-ink">{r?.title ?? "Recipe"}</span>
                  <span className="text-[13px] text-muted">{mealLabel(m.planned_for, m.slot)}</span>
                </span>
                {r && <DishStatus r={r} />}
              </li>
            );
          })}
        </ul>
        {placed.unfilled > 0 && <p className="mt-2 text-sm text-muted">{plural(placed.unfilled, "meal")} stayed empty. Loosen the theme to fill {placed.unfilled === 1 ? "it" : "them"}.</p>}
        {error && <p className="mt-2 text-sm text-chilli">{error}</p>}
      </Sheet>
    );

  return (
    <Sheet
      title={title}
      sub={sub}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-yolk w-full" disabled={busy || cells.length === 0 || choices === 0} onClick={() => void roll(false)}>
            <Die size={19} className={busy ? "animate-dice" : ""} />
            {days.length === 0 ? "These days have gone" : cells.length === 0 ? "No empty meals to fill" : losing > 0 ? `Replace ${plural(losing, "dish", "dishes")} and roll` : `Fill ${plural(cells.length, "empty meal")}`}
          </button>
          {error && <p className="mt-2 text-center text-sm text-chilli">{error}</p>}
        </>
      }
    >
      <h3 className="mb-2 text-sm font-semibold text-ink">What kind</h3>
      <div className="flex flex-wrap gap-2">
        {THEMES.map(([label, on, toggle]) => (
          <button key={label} className="chip-toggle" data-on={on(filters)} aria-pressed={on(filters)} onClick={() => change(toggle(filters))}>
            {label}
          </button>
        ))}
      </div>
      <h3 className="mb-2 mt-5 text-sm font-semibold text-ink">Cuisine</h3>
      <div className="flex flex-wrap gap-2">
        {cuisines.map(([c]) => {
          const on = (filters.cuisines ?? []).includes(c);
          return (
            <button key={c} className="chip-toggle" data-on={on} aria-pressed={on} onClick={() => toggleCuisine(c)}>
              {c}
            </button>
          );
        })}
      </div>
      {(anyPlanned || scope.kind === "week") && <h3 className="mb-2 mt-5 text-sm font-semibold text-ink">Where it goes</h3>}
      {anyPlanned && (
        <Segmented
          label="Where it goes"
          options={[
            ["fill_empty", "Empty meals only"],
            ["replace", "Start over"],
          ]}
          value={mode}
          onChange={setMode}
        />
      )}
      {scope.kind === "week" && (
        <label className="mt-1 flex min-h-12 items-center gap-3 text-[15px] text-body">
          <input type="checkbox" checked={sunday} onChange={(e) => setSunday(e.target.checked)} className="h-5 w-5 accent-brand" />
          Plan Sunday too
        </label>
      )}
      <p className="mt-3 text-sm text-muted" aria-live="polite">
        {choices === 0
          ? "No dish fits all of that. Turn something off."
          : `${plural(choices, "dish", "dishes")} to draw from${dry.length ? `, none for ${dry.map((s) => SLOT_LABEL[s].toLowerCase()).join(" or ")}` : ""}.`}
      </p>
    </Sheet>
  );
}
