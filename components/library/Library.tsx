"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { LibraryAnswer } from "@/app/api/library/route";
import type { LibraryRecipe } from "@/lib/library/types";
import { applyFilters, countFilters, inTab, NO_FILTERS, parseView, sortRecipes, viewToQuery, type Filters, type Tab, type View } from "@/lib/library/filter";
import { searchRecipes, searchWords } from "@/lib/library/search";
import { buildShelves, cuisineCounts, type Shelf } from "@/lib/library/shelves";
import { PageHead } from "@/components/ui/PageHead";
import { useStale } from "@/components/ui/useStale";
import { EmptyState, Yolk } from "@/components/ui/Yolk";
import { ChevronRightIcon, SearchIcon, SlidersIcon, XIcon } from "@/components/icons";
import { Die } from "@/components/plan/Die";
import { applyFacts } from "@/lib/library/facts";
import { useFacts } from "./facts";
import { readKept } from "./kept";
import { DishPlate, DishRow } from "./Dish";
import { FilterSheet } from "./FilterSheet";
import { SurpriseSheet } from "./SurpriseSheet";

const TABS: [Tab, string][] = [
  ["browse", "Browse"],
  ["try", "Never tried"],
  ["goto", "Go-tos"],
  ["all", "All"],
];

const SHELF_TAB: Partial<Record<Shelf["key"], Tab>> = { pinned: "try", goto: "goto", quicknew: "try" };

export function Library({
  recipes: fromPage,
  initial,
  planner,
  today,
  fetchedAt: pageAt,
}: {
  recipes: LibraryRecipe[];
  initial: View;
  planner: boolean;
  today: string;
  fetchedAt: number;
}) {
  // Served from the router's memory? Ask for the list again behind the scenes. Only the list:
  // router.refresh() would lose the scroll here, because the address has moved since the page was made.
  const [again, setAgain] = useState<LibraryAnswer | null>(null);
  useStale(pageAt, async () => {
    try {
      const res = await fetch("/api/library", { cache: "no-store" });
      if (res.ok) setAgain((await res.json()) as LibraryAnswer);
    } catch {
      /* no signal: the list on screen is a few minutes old at most */
    }
  });
  const { recipes: fromServer, fetchedAt } = again && again.fetchedAt > pageAt ? again : { recipes: fromPage, fetchedAt: pageAt };
  const facts = useFacts(fetchedAt);
  const recipes = useMemo(() => applyFacts(fromServer, facts, fetchedAt), [fromServer, facts, fetchedAt]);
  const [view, setView] = useState<View>(planner ? initial : { ...initial, tab: "all" });
  const address = useSearchParams();
  const [sheet, setSheet] = useState<"filters" | "surprise" | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  // The address is where the view lives. Back restores this page as it was first opened, and
  // the Recipes tab leads to a bare /recipes, so when the two disagree the address is right.
  const queryOf = (v: View) => viewToQuery(planner ? v : { ...v, tab: "browse" });
  useEffect(() => {
    const live = window.location.search;
    if (window.location.pathname !== "/recipes" || live === queryOf(view)) return;
    const v = parseView(new URLSearchParams(live));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address moved without us
    setView(planner ? v : { ...v, tab: "all", filters: { ...v.filters, by: null } });
    // Only when the address moves: our own edits have already set both.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address]);

  function update(patch: Partial<View>) {
    const next = { ...view, ...patch };
    setView(next);
    window.history.replaceState(null, "", `/recipes${queryOf(next)}`);
  }
  /** Changing what is listed starts the list from its top. */
  function show(patch: Partial<View>) {
    update(patch);
    const top = list.current?.offsetTop ?? 0;
    if (window.scrollY > top) window.scrollTo({ top });
  }

  const query = useDeferredValue(view.q);
  const searching = searchWords(query).length > 0;
  const active = countFilters(view.filters);
  // Shelves answer "what shall we have?". As soon as something is asked for, answer with a list.
  const tab: Tab = view.tab === "browse" && (active > 0 || view.sort !== "best") ? "all" : view.tab;

  const inThisTab = useMemo(() => recipes.filter((r) => inTab(r, tab)), [recipes, tab]);
  const hits = useMemo(() => (searching ? searchRecipes(applyFilters(recipes, view.filters), query) : []), [searching, recipes, view.filters, query]);
  const listed = useMemo(() => sortRecipes(applyFilters(inThisTab, view.filters), view.sort, tab), [inThisTab, view.filters, view.sort, tab]);
  const shelves = useMemo(() => buildShelves(recipes, today), [recipes, today]);
  const cuisines = useMemo(() => cuisineCounts(recipes), [recipes]);
  const counts = useMemo(
    () => ({ try: recipes.filter((r) => r.status === "new").length, goto: recipes.filter((r) => r.status === "goto").length, all: recipes.length }),
    [recipes],
  );
  const tried = counts.all - counts.try;

  return (
    <main>
      <PageHead
        title="Recipes"
        sub={planner ? `You have tried ${tried} of ${counts.all}.` : "Find a dish to see how it is made."}
        aside={
          planner && (
            <button className="icon-btn btn-weave" onClick={() => setSheet("surprise")} aria-label="Surprise me with a dish">
              <Die size={22} />
            </button>
          )
        }
      />

      <div className="sticky top-[env(safe-area-inset-top)] z-30 bg-page pb-2 pt-1">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="flex gap-2">
            <label className="relative min-w-0 flex-1">
              <SearchIcon size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint" />
              <input
                ref={input}
                type="search"
                enterKeyHint="search"
                value={view.q}
                onChange={(e) => update({ q: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && input.current?.blur()}
                placeholder="Dish or ingredient"
                aria-label="Search recipes by dish or ingredient"
                className="field h-12 pl-11 pr-11 [&::-webkit-search-cancel-button]:hidden"
              />
              {view.q && (
                <button
                  type="button"
                  onClick={() => {
                    update({ q: "" });
                    input.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center text-muted"
                >
                  <XIcon size={18} />
                </button>
              )}
            </label>
            <button
              onClick={() => setSheet("filters")}
              aria-label={active > 0 ? `Filters, ${active} on` : "Filters"}
              className={`icon-btn relative !h-12 !w-12 ${active > 0 ? "bg-brand text-white" : "bg-card text-ink shadow-[inset_0_0_0_1.5px_var(--color-line)]"}`}
            >
              <SlidersIcon size={22} />
              {active > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-yolk px-1 text-xs font-bold text-ink">{active}</span>}
            </button>
          </div>

          {planner && !searching && (
            <div className="mt-2 flex rounded-2xl bg-well p-1" role="tablist" aria-label="Which recipes">
              {TABS.map(([key, label]) => {
                const on = view.tab === key;
                return (
                  <button
                    key={key}
                    role="tab"
                    aria-selected={on}
                    onClick={() => show(key === "browse" ? { tab: key, filters: NO_FILTERS, sort: "best" } : { tab: key })}
                    className={`min-h-10 flex-1 whitespace-nowrap rounded-xl px-1 text-sm transition-colors ${on ? "bg-card font-semibold text-ink shadow-[0_1px_3px_rgb(42_36_18/0.18)]" : "font-medium text-muted"}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
          {active > 0 && <ActiveFilters filters={view.filters} onChange={(filters) => show({ filters })} />}
        </div>
      </div>

      <div ref={list} className="mx-auto max-w-3xl px-4 pt-2 sm:px-6">
        {searching ? (
          <Results hits={hits} query={query} planner={planner} active={active} onClearFilters={() => update({ filters: NO_FILTERS })} />
        ) : tab === "browse" ? (
          <Browse
            shelves={shelves}
            cuisines={cuisines}
            unsorted={recipes.filter((r) => r.status === "new" && !r.want_to_try && !r.stats.next)}
            onTab={(t) => show({ tab: t })}
            onCuisine={(c) => show({ tab: "all", filters: { ...NO_FILTERS, cuisine: [c] } })}
          />
        ) : (
          <>
            {planner && <TabIntro tab={tab} shown={listed.length} of={inThisTab.length} recipes={recipes} />}
            {listed.length === 0 ? (
              <EmptyState mood="wow" title="Nothing fits all of that.">
                <button className="btn btn-primary mt-2" onClick={() => show({ filters: NO_FILTERS })}>
                  Clear the filters
                </button>
              </EmptyState>
            ) : tab === "all" ? (
              // Everything is for finding: rows fit twice the dishes on a phone.
              <ul className="divide-y divide-line-soft">
                {listed.map((r) => (
                  <li key={r.id} className="-mr-3 pr-3 [contain-intrinsic-size:auto_4.75rem] [content-visibility:auto]">
                    <DishRow r={r} planner={planner} />
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="grid grid-cols-2 gap-x-4 gap-y-7 pt-4 sm:grid-cols-3 md:grid-cols-4">
                {listed.map((r, i) => (
                  <li key={r.id} className="[contain-intrinsic-size:auto_15rem] [content-visibility:auto] -m-2 p-2">
                    <DishPlate r={r} planner={planner} eager={i < 4} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      {sheet === "filters" && (
        <FilterSheet
          pool={searching ? recipes : inThisTab}
          filters={view.filters}
          sort={view.sort}
          planner={planner}
          onChange={(filters) => show({ filters })}
          onSort={(sort) => show({ sort })}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === "surprise" && <SurpriseSheet recipes={recipes} onClose={() => setSheet(null)} />}
    </main>
  );
}

function ActiveFilters({ filters, onChange }: { filters: Filters; onChange: (f: Filters) => void }) {
  const chips: [string, Filters][] = [
    ...(["meal", "cuisine", "tag"] as const).flatMap((k) => filters[k].map((v): [string, Filters] => [v, { ...filters, [k]: filters[k].filter((x) => x !== v) }])),
    ...(filters.time !== null ? [[`${filters.time} min or less`, { ...filters, time: null }] as [string, Filters]] : []),
    ...(filters.by !== null ? [[`${filters.by}’s picks`, { ...filters, by: null }] as [string, Filters]] : []),
  ];
  return (
    <div className="scrollbar-none -mx-4 mt-2 flex gap-2 overflow-x-auto px-4">
      {chips.map(([label, without]) => (
        <button key={label} onClick={() => onChange(without)} aria-label={`Remove filter ${label}`} className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-xl bg-brand-tint pl-3 pr-2 text-sm font-medium text-brand-deep">
          {label}
          <XIcon size={15} />
        </button>
      ))}
    </div>
  );
}

function TabIntro({ tab, shown, of, recipes }: { tab: Tab; shown: number; of: number; recipes: LibraryRecipe[] }) {
  const text =
    shown !== of
      ? `${shown} of ${of}`
      : tab === "try"
        ? `${of} dishes you have never had, pinned first.`
        : tab === "goto"
          ? `${of} dishes you rate highly or keep repeating.`
          : `${of} recipes`;
  return (
    <>
      <p className="pt-1 text-sm text-muted">{text}</p>
      {tab === "try" && shown === of && <SortBanner recipes={recipes.filter((r) => r.status === "new" && !r.want_to_try && !r.stats.next)} />}
    </>
  );
}

function SortBanner({ recipes }: { recipes: LibraryRecipe[] }) {
  const [kept, setKept] = useState<Set<string> | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- this phone's memory, unknown to the server
    setKept(readKept());
  }, []);
  const left = kept ? recipes.filter((r) => !kept.has(r.id)).length : recipes.length;
  if (left < 5) return null;
  return (
    <Link href="/recipes/sort" className="card mt-3 flex items-center gap-3 p-3 pr-4 transition-transform active:scale-[0.99]">
      <Yolk mood="wink" size={56} white={false} />
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold leading-tight text-ink">{left} untried dishes to sort</span>
        <span className="mt-0.5 block text-sm text-muted">Swipe to keep one, or say it is not for you.</span>
      </span>
      <ChevronRightIcon size={20} className="text-brand" />
    </Link>
  );
}

function Results({
  hits,
  query,
  planner,
  active,
  onClearFilters,
}: {
  hits: { item: LibraryRecipe; via: string | null }[];
  query: string;
  planner: boolean;
  active: number;
  onClearFilters: () => void;
}) {
  if (hits.length === 0)
    return (
      <EmptyState mood="wow" title={`No “${query.trim()}” here.`}>
        {active > 0 ? (
          <button className="btn btn-primary mt-2" onClick={onClearFilters}>
            Search without the filters
          </button>
        ) : planner ? (
          <>
            Try one ingredient, or <Link href="/add" className="font-semibold text-brand underline underline-offset-2">add it as a new recipe</Link>.
          </>
        ) : (
          "Try one ingredient, like tofu or egg."
        )}
      </EmptyState>
    );
  return (
    <>
      <p className="pt-1 text-sm text-muted" role="status">
        {hits.length} {hits.length === 1 ? "match" : "matches"}
      </p>
      <ul className="divide-y divide-line-soft">
        {hits.map((h) => (
          <li key={h.item.id}>
            <DishRow r={h.item} planner={planner} via={h.via} />
          </li>
        ))}
      </ul>
    </>
  );
}

function Browse({
  shelves,
  cuisines,
  unsorted,
  onTab,
  onCuisine,
}: {
  shelves: Shelf[];
  cuisines: [string, number][];
  unsorted: LibraryRecipe[];
  onTab: (t: Tab) => void;
  onCuisine: (c: string) => void;
}) {
  // First paint draws what fits on a phone; the rest of each shelf follows once the page is up.
  const each = useDeferredValue(14, 4);
  return (
    <div className="space-y-8 pb-4 pt-2">
      {shelves.map((s, i) => {
        const to = SHELF_TAB[s.key];
        return (
          <section key={s.key} aria-labelledby={`shelf-${s.key}`} className={i > 1 ? "-mx-4 px-4 [contain-intrinsic-size:auto_18rem] [content-visibility:auto] sm:-mx-6 sm:px-6" : undefined}>
            <div className="flex items-center justify-between">
              <h2 id={`shelf-${s.key}`} className="font-display text-[1.375rem] leading-tight text-ink">
                {s.title}
              </h2>
              {to && (
                <button onClick={() => onTab(to)} className="btn btn-ghost btn-sm -mr-3">
                  See all
                </button>
              )}
            </div>
            <ul className="scrollbar-none -mx-4 flex snap-x snap-proximity scroll-pl-4 gap-4 overflow-x-auto px-4 pb-1 pt-3 sm:-mx-6 sm:scroll-pl-6 sm:px-6">
              {s.recipes.slice(0, each).map((r, j) => (
                <li key={r.id} className="w-36 shrink-0 snap-start">
                  <DishPlate r={r} planner shelf={s.key} eager={i === 0 && j < 3} />
                </li>
              ))}
            </ul>
            {s.key === "pinned" && <SortBanner recipes={unsorted} />}
          </section>
        );
      })}
      <section aria-labelledby="shelf-cuisine">
        <h2 id="shelf-cuisine" className="font-display text-[1.375rem] leading-tight text-ink">
          By cuisine
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {cuisines.map(([c, n]) => (
            <button key={c} onClick={() => onCuisine(c)} className="card flex min-h-12 items-center gap-2 !rounded-2xl px-4 text-[15px] font-semibold text-ink hover:text-brand">
              {c}
              <span className="text-sm font-medium tabular-nums text-faint">{n}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
