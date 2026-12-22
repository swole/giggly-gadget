"use client";

// /spend: what the week's shop cost, who is owed, and the line items behind each receipt.
// Planners only (the route guards it). Realtime, so a total Shallaine saves at the till shows
// here without a refresh.

import { useState } from "react";
import Link from "next/link";
import { formatDollars, formatSgd } from "@/lib/money";
import { addDays, formatDayLong, formatWeekLabel, formatWeekRange } from "@/lib/week";
import { useRole } from "@/components/role/RoleProvider";
import { expenseCents, itemCents, paidWithLabel, tickedWithoutReceipt, totalsByShop, weekTotal } from "@/lib/spend/summary";
import { useExpenses } from "@/lib/spend/useExpenses";
import { useStale } from "@/components/ui/useStale";
import { SPEND_SHOPS, SPEND_SHOP_LABEL, type Expense, type SpendShop, type SpendState } from "@/lib/spend/types";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, ShopIcon } from "@/components/icons";
import { PageHead } from "@/components/ui/PageHead";
import { EmptyState } from "@/components/ui/Yolk";
import { SpendSheet } from "./SpendSheet";
import type { GroceryRow } from "@/components/GroceryList";

export function SpendPage({
  initial,
  rows,
  trend: weeks,
  fetchedAt,
}: {
  initial: SpendState;
  /** serverNow() of the page, so a copy from the router's memory refetches. */
  fetchedAt: number;
  rows: GroceryRow[];
  trend: { week_of: string; cents: number }[];
}) {
  const role = useRole();
  const spend = useExpenses(initial);
  useStale(fetchedAt, () => void spend.refresh());
  const week = initial.week_of;
  const [open, setOpen] = useState<number | null>(null);
  const [sheetShop, setSheetShop] = useState<SpendShop | null>(null);
  const [paidBack, setPaidBack] = useState<{ ids: number[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totals = totalsByShop(spend.expenses);
  const total = weekTotal(spend.expenses);
  // This week moves while the page is open; the bars and the total above them must agree.
  const trend = weeks.map((t) => (t.week_of === week ? { ...t, cents: total } : t));
  const maxBar = Math.max(1, ...trend.map((t) => t.cents));

  async function reimburse(ids: number[], undo = false) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/spend/reimburse", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids, undo }),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setError(j.error ?? "Could not save. Try again.");
        return;
      }
      setPaidBack(undo ? null : { ids });
      if (!undo) setTimeout(() => setPaidBack(null), 8000);
      await spend.refresh();
    } catch {
      setError("No connection. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const missing = tickedWithoutReceipt(rows, spend.expenses, "supermarket");
  const undo = paidBack && (
    <button onClick={() => void reimburse(paidBack.ids, true)} disabled={busy} className="btn btn-ghost -mr-2">
      Undo
    </button>
  );

  return (
    <main>
      <PageHead
        title="Spending"
        aside={
          <Link href={`/grocery?week=${week}`} className="btn btn-weave">
            List
          </Link>
        }
      >
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center justify-between weave-bar rounded-[var(--radius-btn)]">
            <Link href={`/spend?week=${addDays(week, -7)}`} className="icon-btn hover:bg-white/15" aria-label="Week before">
              <ChevronLeftIcon size={22} />
            </Link>
            <span className="truncate text-[15px] font-semibold tabular-nums">{formatWeekRange(week)}</span>
            <Link href={`/spend?week=${addDays(week, 7)}`} className="icon-btn hover:bg-white/15" aria-label="Week after">
              <ChevronRightIcon size={22} />
            </Link>
          </div>
          <span className="flex h-11 shrink-0 items-center rounded-[var(--radius-btn)] bg-card px-3 text-xl font-semibold tabular-nums">{formatSgd(total)}</span>
        </div>
      </PageHead>

      <div className="mx-auto max-w-3xl space-y-4 px-3 pt-1 sm:px-6">
        {!initial.ready && <p className="rounded-2xl bg-yolk-tint px-4 py-3 text-[15px] text-ink">Spend tracking switches on once migration 0008 has run on the database.</p>}
        {error && <p className="px-1 text-[15px] text-chilli">{error}</p>}

        <section className="card flex items-center gap-3 px-4 py-3.5" aria-label="Owed to Shallaine">
          <div className="min-w-0 flex-1">
            {spend.owed.cents > 0 ? (
              <>
                <p className="text-sm text-muted">You owe Shallaine</p>
                <p className="text-2xl font-semibold tabular-nums leading-tight text-ink">{formatSgd(spend.owed.cents)}</p>
                <p className="text-sm text-muted">Their cash since {formatDayLong(spend.owed.since ?? week)}</p>
              </>
            ) : (
              <p className="text-base font-medium text-ink">{paidBack ? "Paid back." : "Nothing owed to Shallaine."}</p>
            )}
          </div>
          {spend.owed.cents > 0 && !paidBack ? (
            <button onClick={() => void reimburse(spend.owed.ids)} disabled={busy} className="btn btn-primary">
              Mark paid back
            </button>
          ) : (
            undo
          )}
        </section>

        {spend.expenses.length === 0 ? (
          <EmptyState title="Nothing logged this week.">Add what a shop cost from its heading on the shopping list.</EmptyState>
        ) : (
          <>
            <section className="card divide-y divide-line-soft px-4" aria-label="By shop">
              {SPEND_SHOPS.filter((x) => totals[x].count > 0).map((x) => (
                <div key={x} className="flex min-h-14 items-center gap-3">
                  <span className="text-brand">
                    <ShopIcon shop={x === "other" ? "either" : x} size={24} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-medium leading-tight text-ink">{SPEND_SHOP_LABEL[x]}</span>
                    <span className="text-sm text-muted">{paidWithLabel(totals[x])}</span>
                  </span>
                  <span className="text-base font-semibold tabular-nums text-ink">{formatSgd(totals[x].cents)}</span>
                </div>
              ))}
            </section>

            <section className="pt-2">
              <h2 className="font-display mb-2.5 px-1 text-2xl text-ink">Receipts</h2>
              <ul className="space-y-3">
                {spend.expenses.map((e) => (
                  <Receipt key={e.id} e={e} rows={rows} open={open === e.id} onToggle={() => setOpen(open === e.id ? null : e.id)} onFix={() => setSheetShop(e.shop)} />
                ))}
              </ul>
              {missing.length > 0 && <p className="mt-3 px-1 text-sm text-muted">Ticked but on no supermarket receipt: {missing.join(", ")}.</p>}
            </section>
          </>
        )}

        {trend.some((t) => t.cents > 0) && (
          <section className="pt-2">
            <h2 className="font-display mb-2.5 px-1 text-2xl text-ink">Last {trend.length} weeks</h2>
            <div className="card flex items-end gap-2 px-4 pb-3 pt-4">
              {trend.map((t) => (
                <div key={t.week_of} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <span className="text-xs tabular-nums text-body">{t.cents > 0 ? formatDollars(t.cents) : ""}</span>
                  <div className={`w-full rounded-t-md ${t.week_of === week ? "bg-brand" : "bg-line"}`} style={{ height: `${Math.max(3, Math.round((t.cents / maxBar) * 96))}px` }} aria-hidden />
                  <span className="whitespace-nowrap text-[11px] text-muted">{formatWeekLabel(t.week_of)}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* A real anchor: this is a file download from a route handler, so client navigation
            would fetch the CSV and render nothing. */}
        <a href="/api/spend/export" download className="btn btn-ghost w-full" title="CSV for the household ledger. Card rows carry the key that matches the UOB statement line.">
          Export for the ledger
        </a>
      </div>

      {sheetShop && (
        <SpendSheet
          shop={sheetShop}
          week={week}
          expenses={spend.expenses.filter((e) => e.shop === sheetShop)}
          rows={rows}
          role={role}
          onClose={() => setSheetShop(null)}
          onSaved={() => void spend.refresh()}
        />
      )}
    </main>
  );
}

function Receipt({ e, rows, open, onToggle, onFix }: { e: Expense; rows: GroceryRow[]; open: boolean; onToggle: () => void; onFix: () => void }) {
  return (
    <li className="card">
      <button onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold leading-tight text-ink">{e.merchant ?? SPEND_SHOP_LABEL[e.shop]}</span>
          <span className="block text-sm text-muted">{[formatDayLong(e.spent_on), e.paid_with, e.added_by].filter(Boolean).join(", ")}</span>
          {e.reimbursable && <span className={`block text-sm font-medium ${e.reimbursed_at ? "text-leaf" : "text-yolk-deep"}`}>{e.reimbursed_at ? "Paid back" : "Owed"}</span>}
        </span>
        <span className="shrink-0 text-lg font-semibold tabular-nums text-ink">{formatSgd(expenseCents(e))}</span>
        <ChevronDownIcon size={20} className={`shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-line-soft px-4 py-2">
          {e.items.length > 0 ? (
            <ul className="divide-y divide-line-soft">
              {e.items.map((it) => {
                const listed = it.grocery_list_id !== null ? rows.find((x) => x.id === it.grocery_list_id)?.name : null;
                const sub = [it.raw, it.kind === "item" && !listed ? "not on the list" : null].filter(Boolean).join(", ");
                return (
                  <li key={it.id} className="flex items-baseline justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="block text-[15px] leading-tight text-ink first-letter:uppercase">{it.kind === "discount" ? "Discount" : (listed ?? it.name)}</span>
                      {sub && <span className="block text-[13px] text-muted">{sub}</span>}
                    </span>
                    <span className={`shrink-0 text-[15px] tabular-nums ${itemCents(it) < 0 ? "text-leaf" : "text-body"}`}>{formatSgd(itemCents(it))}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-2 text-[15px] text-muted">Just the total. {e.paid_with === "cash" ? "The ticked rows are the list." : "A photo of the receipt would show the lines."}</p>
          )}
          <button onClick={onFix} className="btn btn-ghost -ml-3">
            Fix or remove
          </button>
        </div>
      )}
    </li>
  );
}
