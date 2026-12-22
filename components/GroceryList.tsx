"use client";

// The shopping list. Realtime-subscribed, grouped by where the helper buys things
// (wet market / supermarket / either) with category sub-groups, or by aisle.
// Pantry staples are generated but hidden until toggled. Anyone can add a free-text
// item. The list follows the plan automatically (plan routes rebuild it after every
// change); planners can also force a rebuild.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { displayGroceryRow } from "@/lib/grocery/display";
import { countShop, type NextShop } from "@/lib/grocery/next-shop";
import { addDays, currentWeekMonday, formatWeekRange } from "@/lib/week";
import { CATEGORY_LABEL, CATEGORY_ORDER } from "@/lib/grocery/labels";
import { SHOP_LABEL, SHOP_ORDER, type Shop } from "@/lib/grocery/shop";
import { isPlanner, ROLE_LABEL } from "@/lib/role";
import { useRole } from "@/components/role/RoleProvider";
import { CardsIcon, CategoryIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, CoinsIcon, DotsIcon, JarIcon, PlusIcon, ShopIcon, SwapIcon, TrashIcon, UndoIcon } from "@/components/icons";
import { PageHead } from "@/components/ui/PageHead";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { Toast, useToast } from "@/components/ui/Toast";
import { useStale } from "@/components/ui/useStale";
import { liveReads } from "@/lib/live/reads";
import { EmptyState, Yolk } from "@/components/ui/Yolk";
import { formatSgd } from "@/lib/money";
import { freshSeafoodHint } from "@/lib/grocery/fresh";
import { totalsByShop } from "@/lib/spend/summary";
import { useExpenses } from "@/lib/spend/useExpenses";
import type { SpendShop, SpendState } from "@/lib/spend/types";
import { MoneyChip } from "@/components/spend/MoneyChip";
import { SpendSheet } from "@/components/spend/SpendSheet";

export type GroceryRow = {
  id: number;
  week_of: string;
  name: string;
  qty_min: number | null;
  qty_max: number | null;
  unit: string | null;
  category: string | null;
  recipe_ids: string[];
  checked: boolean;
  checked_by: string | null;
  checked_at: string | null;
  source: "plan" | "manual";
  shop: Shop | null;
  staple: boolean;
  added_by: string | null;
  substituted_for: string | null;
};

type BuildInfo = {
  inserted: number;
  updated: number;
  deleted: number;
  kept_manual: number;
  staples: number;
  meals: number;
  recipes_without_ingredients: string[];
};

const DONE_LINES = ["Basket full. Nicely done.", "That’s the week bought.", "All in. The kitchen is stocked."];

export function GroceryList({
  initial,
  week,
  nextShop = null,
  spend,
  fetchedAt,
}: {
  initial: GroceryRow[];
  week: string;
  fetchedAt: number;
  nextShop?: NextShop;
  /** What this week's shop cost so far, plus whether migration 0008 has run. */
  spend: SpendState;
}) {
  const role = useRole();
  const canBuild = isPlanner(role);
  const [rows, setRows] = useState<GroceryRow[]>(initial);
  const [view, setView] = useState<"shop" | "aisle">("shop");
  const [showStaples, setShowStaples] = useState(false);
  const [adding, setAdding] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [building, setBuilding] = useState(false);
  const [more, setMore] = useState(false);
  const [menuFor, setMenuFor] = useState<GroceryRow | null>(null);
  const { toast, show } = useToast(9000);
  const [subFor, setSubFor] = useState<GroceryRow | null>(null);
  const [live, setLive] = useState<"connecting" | "live" | "reconnecting">("connecting");
  const [justTicked, setJustTicked] = useState<number | null>(null);
  const [doneLine] = useState(() => DONE_LINES[Number(week.slice(-2)) % DONE_LINES.length]);
  // Money: the chip on each shop heading, the sheet it opens, and what is owed back.
  const money = useExpenses(spend);
  const [spendSheet, setSpendSheet] = useState<SpendShop | null>(null);
  const shopTotals = useMemo(() => totalsByShop(money.expenses), [money.expenses]);

  const [reads] = useState(() => liveReads<{ rows: GroceryRow[]; ahead: NextShop }>());
  const [next, setNext] = useState<NextShop>(nextShop);

  // Everything live on the page: the rows, and how far next week's list has come.
  async function refetch() {
    await reads.refresh(
      async () => {
        try {
          const supa = supabaseBrowser();
          const [list, ahead] = await Promise.all([supa.from("grocery_list").select("*").eq("week_of", week), nextShop && countShop(supa, nextShop.week)]);
          return list.data && { rows: list.data as GroceryRow[], ahead };
        } catch {
          return null;
        }
      },
      (v) => {
        setRows(v.rows);
        if (v.ahead) setNext(v.ahead); // no count this time: keep the last one
      },
    );
  }

  // Money comes back stale as well: an amount logged a minute ago must not look unlogged.
  useStale(fetchedAt, () => {
    void refetch();
    void money.refresh();
  });

  useEffect(() => {
    const supa = supabaseBrowser();
    const ch = supa
      .channel(`grocery:${week}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "grocery_list", filter: `week_of=eq.${week}` },
        (payload) => {
          reads.heard();
          setRows((prev) => {
            if (payload.eventType === "INSERT") {
              const n = payload.new as GroceryRow;
              return prev.some((r) => r.id === n.id) ? prev : [...prev, n];
            }
            if (payload.eventType === "UPDATE") {
              const n = payload.new as GroceryRow;
              return prev.some((r) => r.id === n.id) ? prev.map((r) => (r.id === n.id ? n : r)) : [...prev, n];
            }
            if (payload.eventType === "DELETE") {
              return prev.filter((r) => r.id !== (payload.old as GroceryRow).id);
            }
            return prev;
          });
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setLive("live");
          void refetch(); // pull what changed before it was listening, on a first join too
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setLive("reconnecting");
        }
      });
    // A phone that slept in the shop: refresh when it wakes.
    const onVis = () => {
      if (document.visibilityState === "visible") void refetch();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      supa.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [week]);

  const visible = useMemo(() => rows.filter((r) => showStaples || !r.staple), [rows, showStaples]);
  const stapleCount = rows.filter((r) => r.staple).length;
  const totalCount = visible.length;
  const checkedCount = visible.filter((r) => r.checked).length;
  const allBought = totalCount > 0 && checkedCount === totalCount;

  // Group: by shop (then category) or by aisle (category only)
  const groups = useMemo(() => {
    const sortRows = (a: GroceryRow, b: GroceryRow) =>
      Number(a.checked) - Number(b.checked) || a.name.localeCompare(b.name);
    if (view === "aisle") {
      const buckets: Record<string, GroceryRow[]> = {};
      for (const r of visible) (buckets[r.category ?? "other"] ??= []).push(r);
      return CATEGORY_ORDER.filter((c) => buckets[c]?.length).map((c) => ({
        key: c,
        title: CATEGORY_LABEL[c] ?? c,
        icon: <CategoryIcon category={c} size={24} />,
        sections: [{ key: c, title: null as string | null, rows: buckets[c].sort(sortRows) }],
      }));
    }
    const byShop: Record<string, Record<string, GroceryRow[]>> = {};
    for (const r of visible) {
      const s = r.shop ?? "supermarket";
      const c = r.category ?? "other";
      ((byShop[s] ??= {})[c] ??= []).push(r);
    }
    return SHOP_ORDER.filter((s) => byShop[s]).map((s) => ({
      key: s,
      title: SHOP_LABEL[s],
      icon: <ShopIcon shop={s} size={24} />,
      sections: CATEGORY_ORDER.filter((c) => byShop[s][c]?.length).map((c) => ({
        key: c,
        title: CATEGORY_LABEL[c] ?? c,
        rows: byShop[s][c].sort(sortRows),
      })),
    }));
  }, [visible, view]);

  async function toggle(row: GroceryRow) {
    const newChecked = !row.checked;
    const checkedBy = newChecked ? (role ? ROLE_LABEL[role] : null) : null;
    const checkedAt = newChecked ? new Date().toISOString() : null;
    setRows((prev) =>
      prev.map((r) => (r.id === row.id ? { ...r, checked: newChecked, checked_by: checkedBy, checked_at: checkedAt } : r)),
    );
    if (newChecked) {
      setJustTicked(row.id);
      try { navigator.vibrate?.(8); } catch {}
    }
    await reads.edit(async () => {
      try {
        const { error } = await supabaseBrowser()
          .from("grocery_list")
          .update({ checked: newChecked, checked_by: checkedBy, checked_at: checkedAt })
          .eq("id", row.id);
        if (error) throw error;
      } catch {
        setRows((prev) => prev.map((r) => (r.id === row.id ? row : r)));
        void refetch(); // it may have been saved, with only the answer lost
      }
    });
  }

  async function setStaple(row: GroceryRow, staple: boolean) {
    setMenuFor(null);
    setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, staple } : r)));
    await reads.edit(async () => {
      try {
        const res = await fetch("/api/staples", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: row.name, staple, week_of: week }),
        });
        if (!res.ok) throw new Error();
      } catch {
        setRows((prev) => prev.map((r) => (r.id === row.id ? row : r)));
        void refetch(); // it may have been saved, with only the answer lost
      }
    });
  }

  async function removeRow(row: GroceryRow) {
    setMenuFor(null);
    setRows((prev) => prev.filter((r) => r.id !== row.id));
    await reads.edit(async () => {
      try {
        const { error } = await supabaseBrowser().from("grocery_list").delete().eq("id", row.id);
        if (error) throw error;
      } catch {
        setRows((prev) => (prev.some((r) => r.id === row.id) ? prev : [...prev, row]));
        void refetch();
      }
    });
  }

  async function addManual(e: React.FormEvent) {
    e.preventDefault();
    const name = adding.trim();
    if (!name) return;
    setAddError(null);
    try {
      const res = await fetch("/api/grocery/manual", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, week_of: week }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setAddError(j.error ?? "Could not add it. Try again.");
        return;
      }
      const j = (await res.json()) as { row: GroceryRow };
      reads.heard();
      setRows((prev) =>
        prev.some((r) => r.id === j.row.id) ? prev.map((r) => (r.id === j.row.id ? j.row : r)) : [...prev, j.row],
      );
      setAdding("");
    } catch {
      setAddError("No connection. Try again.");
    }
  }

  async function build() {
    setBuilding(true);
    try {
      const res = await fetch("/api/grocery/build", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ week_of: week }),
      });
      setMore(false); // the toast sits under an open sheet
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        show({ text: j.error ?? "Could not rebuild the list. Try again." });
      } else {
        const info = (await res.json()) as BuildInfo;
        await refetch(); // Realtime delivers the rows; refetch anyway in case the socket was asleep.
        const gaps = info.recipes_without_ingredients;
        show({
          text:
            gaps.length > 0
              ? `Rebuilt. Add these by hand, they have no ingredients: ${gaps.join(", ")}`
              : info.inserted + info.updated + info.deleted === 0
                ? "The list already matches the plan"
                : `Rebuilt: ${info.inserted} new, ${info.updated} changed, ${info.deleted} gone`,
        });
      }
    } catch {
      setMore(false);
      show({ text: "No connection. Try again." });
    } finally {
      setBuilding(false);
    }
  }

  async function clearAll() {
    setMore(false);
    try {
      const res = await fetch("/api/grocery/clear", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ week_of: week }),
      });
      if (!res.ok) throw new Error();
      reads.heard();
      setRows([]);
      show({ text: "List cleared" });
    } catch {
      show({ text: "Could not clear the list. Try again." });
    }
  }

  const ahead = week > currentWeekMonday();
  const spent = (["wet_market", "supermarket", "other"] as const)
    .filter((k) => shopTotals[k].cents > 0)
    .map((k) => `${k === "other" ? "Other" : SHOP_LABEL[k]} ${formatSgd(shopTotals[k].cents)}`)
    .join(", ");
  const owed = money.owed.cents > 0 ? (role === "helper" ? `You are owed ${formatSgd(money.owed.cents)}.` : `You owe ${ROLE_LABEL.helper} ${formatSgd(money.owed.cents)}.`) : null;

  return (
    <main>
      <PageHead
        title="Shopping"
        sub={live === "reconnecting" ? "Reconnecting" : totalCount === 0 ? "Nothing on the list yet." : allBought ? "All bought." : `${checkedCount} of ${totalCount} bought`}
        aside={
          <Link href="/cards" prefetch className="icon-btn btn-weave" aria-label="Loyalty cards">
            <CardsIcon size={22} />
          </Link>
        }
      >
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center justify-between weave-bar rounded-[var(--radius-btn)]">
            <Link href={`/grocery?week=${addDays(week, -7)}`} className="icon-btn hover:bg-white/15" aria-label="Week before">
              <ChevronLeftIcon size={22} />
            </Link>
            <span className="truncate text-[15px] font-semibold tabular-nums">{formatWeekRange(week)}</span>
            <Link href={`/grocery?week=${addDays(week, 7)}`} className="icon-btn hover:bg-white/15" aria-label="Week after">
              <ChevronRightIcon size={22} />
            </Link>
          </div>
          <button onClick={() => setMore(true)} className="icon-btn btn-weave" aria-label="More for this list">
            <DotsIcon size={22} />
          </button>
        </div>
        {totalCount > 0 && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-card/70" role="progressbar" aria-label="Bought" aria-valuemin={0} aria-valuemax={totalCount} aria-valuenow={checkedCount}>
            <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${(checkedCount / totalCount) * 100}%` }} />
          </div>
        )}
      </PageHead>

      <div className="mx-auto max-w-3xl px-3 pt-1 sm:px-6">
        {allBought && (
          <div className="animate-slide-up mb-3 flex items-center gap-3 rounded-2xl bg-leaf-tint px-4 py-2.5 text-leaf">
            <Yolk mood="laugh" size={44} white={false} wobble="once" />
            <span className="text-base font-semibold">{doneLine}</span>
          </div>
        )}
        {money.ready && (spent || owed) && (
          <p className="mb-3 flex items-start gap-2.5 px-1 text-[15px] text-body">
            <CoinsIcon size={18} className="mt-0.5 shrink-0 text-muted" />
            <span>
              {spent && `${spent}. `}
              {owed && <span className="font-semibold text-yolk-deep">{owed}</span>}
            </span>
          </p>
        )}

        {/* Saturday shop: from Friday the current week points at next week's list. */}
        {next && (next.meals > 0 || canBuild) && (
          <Link href={next.meals > 0 ? `/grocery?week=${next.week}` : `/plan?week=${next.week}`} className="card mb-3 flex items-center gap-3 p-3 pr-4">
            <Yolk mood={next.meals > 0 ? "happy" : "sleepy"} size={48} white={false} />
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold leading-tight text-ink">{next.meals > 0 ? "Next week’s list" : "Next week has no plan yet"}</span>
              <span className="text-sm text-muted">
                {next.meals === 0
                  ? "Plan it and the list writes itself."
                  : next.items > 0
                    ? `${next.items} ${next.items === 1 ? "item" : "items"} for ${next.meals} ${next.meals === 1 ? "dish" : "dishes"}`
                    : `${next.meals} ${next.meals === 1 ? "dish" : "dishes"} planned, list on its way`}
              </span>
            </span>
            <ChevronRightIcon size={20} className="text-brand" />
          </Link>
        )}
        {ahead && (
          <div className="mb-3 flex items-center gap-3 rounded-2xl bg-yolk-tint py-1.5 pl-4 pr-1.5 text-[15px] text-ink">
            <span className="flex-1">This list is for a week ahead.</span>
            <Link href="/grocery" className="btn btn-ghost">
              This week
            </Link>
          </div>
        )}

        <form onSubmit={addManual} className="relative">
          <input value={adding} onChange={(e) => setAdding(e.target.value)} enterKeyHint="done" placeholder="Add an item" aria-label="Add an item" className="field h-12 pr-13" />
          <button type="submit" disabled={!adding.trim()} className="icon-btn absolute right-0.5 top-0.5 text-brand disabled:text-faint" aria-label="Add to the list">
            <PlusIcon size={24} />
          </button>
        </form>
        {addError && <p className="mt-1.5 px-1 text-sm text-chilli">{addError}</p>}

        {groups.length === 0 ? (
          <EmptyState title="Nothing to buy yet.">
            {canBuild ? "Plan the week and the list writes itself." : "The list fills in once Johnny or Lydia plan the week."}
            {canBuild && (
              <Link href={`/plan?week=${week}`} className="btn btn-primary mt-4">
                Open the plan
              </Link>
            )}
          </EmptyState>
        ) : (
          <div className="mt-4 space-y-4">
            {groups.map((g) => {
              const all = g.sections.flatMap((x) => x.rows);
              const left = all.filter((x) => !x.checked).length;
              return (
                <section key={g.key} className="card px-4 pb-2 pt-3" aria-label={g.title}>
                  <div className="flex min-h-11 items-center gap-2.5">
                    <span className="text-brand" aria-hidden>
                      {g.icon}
                    </span>
                    <h2 className="font-display whitespace-nowrap text-xl text-ink">{g.title}</h2>
                    <span className={`whitespace-nowrap text-sm tabular-nums ${left === 0 ? "font-semibold text-leaf" : "text-muted"}`}>{left === 0 ? "Done" : `${left} left`}</span>
                    {/* Money goes in where the trip ends: on the shop she just finished. */}
                    {money.ready && view === "shop" && (g.key === "wet_market" || g.key === "supermarket") && (
                      <span className="ml-auto">
                        <MoneyChip
                          shop={g.key}
                          cents={shopTotals[g.key as SpendShop].cents}
                          count={shopTotals[g.key as SpendShop].count}
                          nudge={left === 0 && shopTotals[g.key as SpendShop].count === 0}
                          onClick={() => setSpendSheet(g.key as SpendShop)}
                        />
                      </span>
                    )}
                  </div>
                  {g.sections.map((x) => (
                    <div key={x.key} className="pb-1.5 pt-1">
                      {x.title && g.sections.length > 1 && <h3 className="text-sm font-medium text-muted">{x.title}</h3>}
                      <ul className="divide-y divide-line-soft">
                        {x.rows.map((row) => (
                          <GroceryRowItem key={row.id} row={row} justTicked={justTicked === row.id} onToggle={toggle} onMenu={() => setMenuFor(row)} />
                        ))}
                      </ul>
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        )}
        {stapleCount > 0 && (
          <button onClick={() => setShowStaples((v) => !v)} aria-pressed={showStaples} className="btn btn-ghost mt-4 w-full">
            <JarIcon size={19} /> {showStaples ? "Hide the pantry staples" : `Show ${stapleCount} pantry staples`}
          </button>
        )}
      </div>

      <Toast toast={toast} onDone={() => show(null)} />

      {more && (
        <ListSheet
          view={view}
          onView={(v) => {
            setView(v);
            setMore(false);
          }}
          spendHref={canBuild && money.ready ? `/spend?week=${week}` : null}
          onBuild={canBuild ? () => void build() : null}
          building={building}
          count={canBuild ? rows.length : 0}
          onClear={() => void clearAll()}
          onClose={() => setMore(false)}
        />
      )}
      {menuFor && (
        <ItemSheet
          row={menuFor}
          canConfigure={canBuild}
          onSwap={() => {
            setSubFor(menuFor);
            setMenuFor(null);
          }}
          onStaple={(v) => void setStaple(menuFor, v)}
          onRemove={() => void removeRow(menuFor)}
          onClose={() => setMenuFor(null)}
        />
      )}
      {subFor && (
        <SubstituteSheet
          row={subFor}
          onClose={() => setSubFor(null)}
          onApplied={(r) => {
            reads.heard();
            setRows((prev) => prev.map((x) => (x.id === r.id ? r : x)));
            setSubFor(null);
          }}
        />
      )}
      {spendSheet && (
        <SpendSheet
          shop={spendSheet}
          week={week}
          expenses={money.expenses.filter((e) => e.shop === spendSheet)}
          rows={rows}
          role={role}
          onClose={() => setSpendSheet(null)}
          onSaved={() => void money.refresh()}
        />
      )}
    </main>
  );
}

const SHEET_ROW = "flex min-h-14 w-full items-center gap-3.5 text-left text-base font-medium disabled:opacity-50";

/** How the list is grouped, and the planners' housekeeping. */
function ListSheet({
  view,
  onView,
  spendHref,
  onBuild,
  building,
  count,
  onClear,
  onClose,
}: {
  view: "shop" | "aisle";
  onView: (v: "shop" | "aisle") => void;
  spendHref: string | null;
  onBuild: (() => void) | null;
  building: boolean;
  /** Items "Clear the list" would remove; 0 hides it. */
  count: number;
  onClear: () => void;
  onClose: () => void;
}) {
  const [sure, setSure] = useState(false);
  return (
    <Sheet title="Shopping list" onClose={onClose}>
      <h3 className="mb-2 text-sm font-semibold text-ink">Group by</h3>
      <Segmented
        label="Group by"
        options={[
          ["shop", "Shop"],
          ["aisle", "Aisle"],
        ]}
        value={view}
        onChange={onView}
      />
      <div className="mt-3 divide-y divide-line-soft text-ink">
        {spendHref && (
          <Link href={spendHref} className={SHEET_ROW}>
            <CoinsIcon size={22} className="text-brand" /> What we spent
          </Link>
        )}
        {onBuild && (
          <button className={SHEET_ROW} disabled={building} onClick={onBuild}>
            <UndoIcon size={22} className="text-brand" />
            <span className="py-2">
              <span className="block leading-tight">{building ? "Rebuilding" : "Rebuild from the plan"}</span>
              <span className="block text-sm font-normal text-muted">It follows the plan by itself; use this if it looks wrong.</span>
            </span>
          </button>
        )}
        {count > 0 &&
          (sure ? (
            <div className="py-3">
              <p className="text-[15px] text-body">Take all {count} items off? The list fills again the next time the plan changes.</p>
              <div className="mt-3 flex gap-3">
                <button className="btn btn-quiet flex-1" onClick={() => setSure(false)}>
                  Keep them
                </button>
                <button className="btn btn-danger flex-1" onClick={onClear}>
                  Clear the list
                </button>
              </div>
            </div>
          ) : (
            <button className={`${SHEET_ROW} text-chilli`} onClick={() => setSure(true)}>
              <TrashIcon size={22} /> Clear the list
            </button>
          ))}
      </div>
    </Sheet>
  );
}

function ItemSheet({ row, canConfigure, onSwap, onStaple, onRemove, onClose }: { row: GroceryRow; canConfigure: boolean; onSwap: () => void; onStaple: (v: boolean) => void; onRemove: () => void; onClose: () => void }) {
  return (
    <Sheet title={<span className="block first-letter:uppercase">{row.name}</span>} onClose={onClose}>
      <div className="divide-y divide-line-soft text-ink">
        <button className={SHEET_ROW} onClick={onSwap}>
          <SwapIcon size={22} className="text-brand" /> No stock? Find a swap
        </button>
        {canConfigure && (
          <button className={SHEET_ROW} onClick={() => onStaple(!row.staple)}>
            <JarIcon size={22} className="text-brand" /> {row.staple ? "Not a pantry staple" : "Always in the pantry"}
          </button>
        )}
        <button className={`${SHEET_ROW} text-chilli`} onClick={onRemove}>
          <TrashIcon size={22} /> {row.source === "plan" ? "We have this, take it off" : "Take it off the list"}
        </button>
      </div>
    </Sheet>
  );
}

type SubOption = { name: string; why: string; qty_note: string | null };

/** "Can't find it" — asks the kitchen brain for 2-3 stall-friendly swaps, one tap applies. */
function SubstituteSheet({ row, onClose, onApplied }: { row: GroceryRow; onClose: () => void; onApplied: (r: GroceryRow) => void }) {
  const [options, setOptions] = useState<SubOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/grocery/substitute", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: row.id, action: "suggest" }),
        });
        const j = (await res.json().catch(() => ({}))) as { options?: SubOption[]; error?: string };
        if (!alive) return;
        if (!res.ok || !j.options) setError(j.error ?? `Failed (${res.status})`);
        else setOptions(j.options);
      } catch {
        if (alive) setError("No connection. Try again.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [row.id]);

  async function apply(name: string) {
    setBusy(name);
    try {
      const res = await fetch("/api/grocery/substitute", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: row.id, action: "apply", name }),
      });
      const j = (await res.json().catch(() => ({}))) as { row?: GroceryRow; error?: string };
      if (!res.ok || !j.row) {
        setError(j.error ?? `Failed (${res.status})`);
        setBusy(null);
        return;
      }
      onApplied(j.row);
    } catch {
      setError("No connection. Try again.");
      setBusy(null);
    }
  }

  return (
    <Sheet title={`Swap ${row.substituted_for ?? row.name}`} sub="What works instead" onClose={onClose}>
      {!options && !error && (
        <div className="flex flex-col items-center gap-2 py-6 text-[15px] text-muted">
          <Yolk mood="wow" size={72} white={false} wobble="loop" />
          Thinking of what works instead
        </div>
      )}
      {error && <p className="py-3 text-[15px] text-chilli">{error}</p>}
      {options && (
        <>
          <ul className="space-y-2.5">
            {options.map((o) => (
              <li key={o.name}>
                <button
                  onClick={() => void apply(o.name)}
                  disabled={busy !== null}
                  className="flex w-full items-center gap-3 rounded-2xl bg-page px-4 py-3 text-left transition-transform active:scale-[0.99] disabled:opacity-60"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold text-ink first-letter:uppercase">{o.name}</span>
                    <span className="block text-sm text-muted">{[o.why, o.qty_note].filter(Boolean).join(". ")}</span>
                  </span>
                  <span className="shrink-0 text-[15px] font-semibold text-brand">{busy === o.name ? "Saving" : "Use"}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted">Only this week. Next week goes back to {row.substituted_for ?? row.name}.</p>
        </>
      )}
    </Sheet>
  );
}

function GroceryRowItem({ row, justTicked, onToggle, onMenu }: { row: GroceryRow; justTicked: boolean; onToggle: (r: GroceryRow) => void; onMenu: () => void }) {
  // Purchase-unit translation: whole vegetables, bunches, heads, full packs.
  // The exact recipe math survives as the sub-note.
  const d = displayGroceryRow({
    name: row.name,
    qty_min: row.qty_min === null ? null : Number(row.qty_min),
    qty_max: row.qty_max === null ? null : Number(row.qty_max),
    unit: row.unit,
    category: row.category,
  });
  const fresh = row.checked ? null : freshSeafoodHint(row.name, row.category);
  const notes = [
    row.substituted_for ? `instead of ${row.substituted_for}` : null,
    d.note,
    row.source === "manual" && row.added_by ? `added by ${row.added_by}` : null,
    row.checked && row.checked_by ? `bought by ${row.checked_by}` : null,
  ].filter(Boolean);
  return (
    <li className="flex items-center">
      <button onClick={() => onToggle(row)} className="flex min-h-13 min-w-0 flex-1 items-center gap-3 py-1.5 text-left" aria-pressed={row.checked}>
        <span
          aria-hidden
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[0.6rem] transition-colors ${
            row.checked ? `bg-leaf text-white ${justTicked ? "animate-tick-in" : ""}` : "text-transparent shadow-[inset_0_0_0_2px_var(--color-box)]"
          }`}
        >
          <CheckIcon size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-base leading-snug first-letter:uppercase ${row.checked ? "text-faint line-through" : "font-medium text-ink"}`}>{d.name}</span>
          {notes.length > 0 && <span className="block text-[13px] leading-tight text-muted">{notes.join(", ")}</span>}
          {fresh && <span className="block text-[13px] leading-tight text-yolk-deep">{fresh}</span>}
        </span>
        <span className={`shrink-0 whitespace-nowrap text-right text-[15px] tabular-nums ${row.checked ? "text-faint" : "text-ink"}`}>
          <span className="font-semibold">{d.qty}</span>
          {d.unit && ` ${d.unit}`}
        </span>
      </button>
      <button onClick={onMenu} className="icon-btn -mr-2.5 !w-10 text-faint" aria-label={`More for ${row.name}`}>
        <DotsIcon size={18} />
      </button>
    </li>
  );
}
