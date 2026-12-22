import { getLunchLocationsBetween, getPlannedMealsForWeek, getTripsOverlapping } from "@/lib/plan/queries";
import { listLibrary } from "@/lib/library/queries";
import { supabaseAdmin } from "@/lib/supabase/server";
import { mealTitle, SLOT_LABEL, type Slot } from "@/lib/plan/types";
import { addDays, currentWeekMonday, formatDayLong, formatWeekLabel, formatWeekRange, isoDow, isValidYmd, weekDates, weekMondayOf } from "@/lib/week";
import { lunchAway, packShort } from "@/lib/plan/lunch";
import { eatersChip, leftoverSources, mealTravel, travellersAt, tripSummary } from "@/lib/plan/travel";
import { CATEGORY_LABEL, CATEGORY_ORDER } from "@/lib/grocery/labels";
import { SHOP_LABEL, SHOP_ORDER, type Shop } from "@/lib/grocery/shop";
import { displayGroceryRow } from "@/lib/grocery/display";
import { PrintButton } from "@/components/plan/PrintButton";

export const dynamic = "force-dynamic";

const ALL_SLOTS: Slot[] = ["breakfast", "lunch", "dinner", "snack"];

// One A4 sheet for the fridge: the week's meals on top, the shopping list below.
export default async function PrintPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  const weekOf = isValidYmd(week) ? weekMondayOf(week) : currentWeekMonday();
  const supa = supabaseAdmin();
  const [meals, recipes, { data: grocery }, lunch, trips] = await Promise.all([
    getPlannedMealsForWeek(weekOf),
    listLibrary(),
    supa.from("grocery_list").select("*").eq("week_of", weekOf).eq("staple", false).order("name"),
    getLunchLocationsBetween(weekOf, addDays(weekOf, 6)),
    getTripsOverlapping(weekOf, addDays(weekOf, 6)),
  ]);
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const withLeftovers = leftoverSources(meals);
  const days = weekDates(weekOf);
  const rows = (grocery ?? []) as { name: string; qty_min: number | null; qty_max: number | null; unit: string | null; category: string | null; shop: Shop | null; checked: boolean }[];
  const byShop = new Map<Shop, Map<string, typeof rows>>();
  for (const r of rows) {
    const s = r.shop ?? "supermarket";
    const c = r.category ?? "other";
    if (!byShop.has(s)) byShop.set(s, new Map());
    const m = byShop.get(s)!;
    if (!m.has(c)) m.set(c, []);
    m.get(c)!.push(r);
  }

  return (
    <main className="print-sheet relative z-10 mx-auto max-w-3xl px-6 py-8 text-ink">
      <style>{`
        @page { size: A4; margin: 12mm; }
        @media print {
          nav, .noprint { display: none !important; }
          body { background: #fff !important; }
          body::before { display: none !important; }
          .print-sheet { max-width: none; padding: 0; }
          .break-avoid { break-inside: avoid; }
        }
      `}</style>
      <header className="flex items-center justify-between gap-4 border-b-2 border-ink pb-2">
        <h1 className="font-display text-2xl leading-tight">{formatWeekRange(weekOf)}</h1>
        <PrintButton />
      </header>
      {trips.map((t) => (
        <p key={t.id} className="mt-2 text-[13px] font-medium text-brand">
          {tripSummary(t)}
        </p>
      ))}

      {(() => {
        // A4 space is precious: no SNACK column when nothing is snacked, no empty
        // rest-day row — the fridge copy shows only what the week actually holds.
        const slots = ALL_SLOTS.filter((s) => s !== "snack" || meals.some((m) => m.slot === "snack"));
        const printDays = days.filter((d) => !(isoDow(d) === 6 && !meals.some((m) => m.planned_for === d)));
        return (
          <table className="mt-4 w-full border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="w-24 py-1 pr-2">Day</th>
                {slots.map((s) => (
                  <th key={s} className="py-1 pr-2">{SLOT_LABEL[s]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {printDays.map((d) => {
                const ms = meals.filter((m) => m.planned_for === d);
                return (
                  <tr key={d} className="break-avoid border-t border-line align-top">
                    <td className="py-2 pr-2 font-semibold text-sm">{formatDayLong(d).replace(/ \d+ \w+$/, "")}<br /><span className="text-xs text-muted">{formatWeekLabel(d)}</span></td>
                    {slots.map((s) => (
                      <td key={s} className="py-2 pr-2">
                        {ms.filter((m) => m.slot === s).map((m) => {
                          const eaters = mealTravel(m, trips, withLeftovers.has(m.id)).eaters;
                          return (
                            <div key={m.id}>
                              {m.leftover_of !== null && <span className="text-muted">Leftovers: </span>}
                              {mealTitle(m, byId)}
                              {eaters !== "both" && <span className="ml-1 text-xs text-muted"> ({eatersChip(eaters)})</span>}
                              {m.note && <div className="mt-0.5 text-xs font-medium text-ink">Note: {m.note}</div>}
                            </div>
                          );
                        })}
                        {s === "lunch" && packShort(lunchAway(lunch, d, travellersAt(trips, d, "lunch"))) && (
                          <div className="text-xs text-brand">
                            {packShort(lunchAway(lunch, d, travellersAt(trips, d, "lunch")))}
                          </div>
                        )}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        );
      })()}

      <h2 className="mt-8 border-b-2 border-ink pb-1 font-semibold text-xl">Shopping list</h2>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Nothing on the list yet.</p>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-x-8 gap-y-4 text-[13px] sm:grid-cols-3">
          {SHOP_ORDER.filter((s) => byShop.has(s)).map((s) => (
            <section key={s} className="break-avoid">
              <h3 className="text-[13px] text-brand">{SHOP_LABEL[s]}</h3>
              {CATEGORY_ORDER.filter((c) => byShop.get(s)!.has(c)).map((c) => (
                <div key={c} className="mt-1.5">
                  <div className="text-xs text-muted">{CATEGORY_LABEL[c]}</div>
                  <ul>
                    {byShop.get(s)!.get(c)!.map((r, i) => {
                      // Same buyable-units translation the live list uses.
                      const d = displayGroceryRow({
                        name: r.name,
                        qty_min: r.qty_min === null ? null : Number(r.qty_min),
                        qty_max: r.qty_max === null ? null : Number(r.qty_max),
                        unit: r.unit,
                        category: r.category,
                      });
                      return (
                        <li key={i} className="flex gap-1.5 leading-snug">
                          <span className="inline-block h-3 w-3 shrink-0 translate-y-0.5 rounded-sm border border-ink" aria-hidden />
                          <span>
                            {d.qty && <span className="tabular-nums font-medium">{d.qty} </span>}
                            {d.unit && <span>{d.unit} </span>}
                            {d.name}
                            {d.note && <span className="text-xs text-muted">, {d.note}</span>}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          ))}
        </div>
      )}
      <footer className="mt-8 text-xs text-faint">
        Plates: Johnny 3 parts, Lydia 2 parts on protein and grains, vegetables equal. Pantry staples are not listed.
      </footer>
    </main>
  );
}
