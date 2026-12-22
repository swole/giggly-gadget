"use client";

import { useMemo, useState } from "react";
import type { LibraryRecipe } from "@/lib/library/types";
import { applyFilters, countFilters, facetCounts, MEALS, NO_FILTERS, PEOPLE, TAGS, TIMES, type Filters, type Sort } from "@/lib/library/filter";
import { Sheet } from "@/components/ui/Sheet";

const SORTS: [Sort, string][] = [
  ["best", "Suggested"],
  ["az", "A to Z"],
  ["times", "Most planned"],
  ["quick", "Quickest"],
];

/** Every way to narrow the list, in one place. Options that would leave nothing are switched off. */
export function FilterSheet({
  pool,
  filters,
  sort,
  planner,
  onChange,
  onSort,
  onClose,
}: {
  pool: LibraryRecipe[];
  filters: Filters;
  sort: Sort;
  planner: boolean;
  onChange: (f: Filters) => void;
  onSort: (s: Sort) => void;
  onClose: () => void;
}) {
  const counts = useMemo(() => facetCounts(pool, filters), [pool, filters]);
  const left = useMemo(() => applyFilters(pool, filters).length, [pool, filters]);
  const cuisines = useMemo(() => {
    // Ordered by the whole pool, so options hold still while other filters change their counts.
    const size = (c: string) => (c === "Other" ? -1 : pool.filter((r) => r.cuisine === c).length);
    return Object.keys(counts.cuisine).sort((a, b) => size(b) - size(a) || a.localeCompare(b));
  }, [counts.cuisine, pool]);

  const flip = (key: "meal" | "cuisine" | "tag", v: string) =>
    onChange({ ...filters, [key]: filters[key].includes(v) ? filters[key].filter((x) => x !== v) : [...filters[key], v] });

  const option = (label: string, on: boolean, n: number, onClick: () => void) => (
    <button key={label} type="button" className="chip-toggle" data-on={on} aria-pressed={on} disabled={n === 0 && !on} onClick={onClick}>
      {label}
      <span className={`text-xs tabular-nums ${on ? "text-white/80" : "text-faint"}`}>{n}</span>
    </button>
  );

  return (
    <Sheet
      title="Filters"
      onClose={onClose}
      footer={
        <div className="flex gap-3">
          <button className="btn btn-quiet" disabled={countFilters(filters) === 0} onClick={() => onChange(NO_FILTERS)}>
            Clear
          </button>
          <button className="btn btn-primary flex-1" onClick={onClose}>
            {left === 0 ? "Nothing matches" : `Show ${left} ${left === 1 ? "recipe" : "recipes"}`}
          </button>
        </div>
      }
    >
      <Group title="Meal">{MEALS.filter((m) => counts.meal[m] > 0 || filters.meal.includes(m)).map((m) => option(m, filters.meal.includes(m), counts.meal[m], () => flip("meal", m)))}</Group>
      <Group title="Ready in">
        {TIMES.map((t) => option(`${t} min`, filters.time === t, counts.time[t], () => onChange({ ...filters, time: filters.time === t ? null : t })))}
      </Group>
      <Group title="Cuisine" first={5} open={cuisines.slice(5).some((c) => filters.cuisine.includes(c))}>
        {cuisines.map((c) => option(c, filters.cuisine.includes(c), counts.cuisine[c], () => flip("cuisine", c)))}
      </Group>
      <Group title="Good for" first={4} open={TAGS.slice(4).some((t) => filters.tag.includes(t))}>
        {TAGS.filter((t) => counts.tag[t] > 0 || filters.tag.includes(t)).map((t) => option(t === "Meal Prep Friendly" ? "Meal prep" : t, filters.tag.includes(t), counts.tag[t], () => flip("tag", t)))}
      </Group>
      {planner && (
        <Group title="Picked by">{PEOPLE.map((p) => option(p, filters.by === p, counts.by[p], () => onChange({ ...filters, by: filters.by === p ? null : p })))}</Group>
      )}
      <Group title="Order">
        {SORTS.filter(([s]) => planner || s !== "times").map(([s, label]) => (
          <button key={s} type="button" className="chip-toggle" data-on={sort === s} aria-pressed={sort === s} onClick={() => onSort(s)}>
            {label}
          </button>
        ))}
      </Group>
    </Sheet>
  );
}

/** One question. Long answers show the first few, and the rest on request. */
function Group({ title, first, open = false, children }: { title: string; first?: number; open?: boolean; children: React.ReactNode[] }) {
  const [all, setAll] = useState(open);
  const cut = first !== undefined && !all && children.length > first + 1;
  return (
    <section className="mb-5">
      <h3 className="mb-2 text-sm font-semibold text-ink">{title}</h3>
      <div className="flex flex-wrap gap-2">
        {cut ? children.slice(0, first) : children}
        {cut && (
          <button type="button" onClick={() => setAll(true)} className="chip-toggle !bg-transparent !px-2 !font-semibold !text-brand">
            {children.length - first} more
          </button>
        )}
      </div>
    </section>
  );
}
