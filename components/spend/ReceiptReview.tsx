"use client";

// After Claude reads the receipt: the total large and editable, then the lines with what each
// one is on the shopping list. Nothing here has to be touched before saving; the point is that
// a wrong number is visible and fixable in one tap.

import { useMemo, useState } from "react";
import { formatAmount, formatSgd, parseSgd } from "@/lib/money";
import { isValidYmd, todayInTz } from "@/lib/week";
import { matchReceiptLines } from "@/lib/spend/match";
import { linesDisagree } from "@/lib/spend/summary";
import { sumCents } from "@/lib/money";
import type { NewExpense, ReceiptRead, SpendShop } from "@/lib/spend/types";
import type { GroceryRow } from "@/components/GroceryList";
import { CheckIcon } from "@/components/icons";
import { Sheet } from "@/components/ui/Sheet";

export function ReceiptReview({
  receipt,
  rows,
  week,
  shop,
  busy,
  error,
  onBack,
  onClose,
  onSave,
}: {
  receipt: ReceiptRead;
  rows: GroceryRow[];
  week: string;
  shop: SpendShop;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onClose: () => void;
  onSave: (payload: NewExpense) => void | Promise<void>;
}) {
  const [merchant, setMerchant] = useState(receipt.merchant ?? "");
  const [spentOn, setSpentOn] = useState(isValidYmd(receipt.spent_on) ? receipt.spent_on : todayInTz());
  const [amount, setAmount] = useState(receipt.total_cents !== null ? String(receipt.total_cents / 100) : "");
  const candidates = useMemo(() => [...rows].sort((a, b) => a.name.localeCompare(b.name)), [rows]);
  const [links, setLinks] = useState<(number | null)[]>(() => matchReceiptLines(receipt.lines, candidates));

  const total = parseSgd(amount);
  const sum = sumCents(receipt.lines.map((l) => l.amount_cents));
  const nameOf = (id: number | null) => (id === null ? null : candidates.find((r) => r.id === id)?.name ?? null);

  function submit() {
    if (!total) return;
    void onSave({
      week_of: week,
      shop,
      merchant: merchant.trim() || null,
      total_cents: total,
      paid_with: "card",
      spent_on: spentOn,
      receipt_read: true,
      items: receipt.lines.map((l, i) => ({
        name: nameOf(links[i]) ?? l.name,
        raw: l.raw,
        qty: l.qty,
        amount_cents: l.amount_cents,
        grocery_list_id: links[i],
        kind: l.kind,
      })),
    });
  }

  return (
    <Sheet
      title="Check the receipt"
      onClose={onClose}
      footer={
        <>
          {error && (
            <p className="mb-2 text-[15px] text-chilli" role="alert">
              {error}
            </p>
          )}
          <div className="flex gap-3">
            <button onClick={onBack} className="btn btn-quiet">
              Back
            </button>
            <button onClick={submit} disabled={busy || !total} className="btn btn-primary flex-1">
              {busy ? "Saving" : total ? `Save ${formatSgd(total)}` : "Save"}
            </button>
          </div>
        </>
      }
    >
      <label className="amount flex items-baseline gap-2 rounded-2xl bg-page px-4 py-3">
        <span className="text-xl font-semibold text-muted">S$</span>
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
          inputMode="decimal"
          aria-label="Total paid"
          placeholder="0.00"
          className="w-full min-w-0 bg-transparent text-4xl font-semibold tabular-nums text-ink outline-none placeholder:text-line"
        />
      </label>
      <div className="mt-3 flex gap-2">
        <input value={merchant} onChange={(e) => setMerchant(e.target.value)} aria-label="Shop name" placeholder="Shop name" className="field min-w-0 flex-1" />
        <input type="date" value={spentOn} onChange={(e) => setSpentOn(e.target.value)} aria-label="Date on the receipt" className="field !w-auto" />
      </div>

      {receipt.warnings.map((w) => (
        <p key={w} className="mt-3 rounded-2xl bg-yolk-tint px-4 py-2.5 text-[15px] text-ink">
          {w}
        </p>
      ))}

      <ul className="mt-3 divide-y divide-line-soft">
        {receipt.lines.map((l, i) => {
          const linked = nameOf(links[i]);
          return (
            <li key={`${l.raw}-${i}`} className="py-2.5">
              <div className="flex items-start gap-3">
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-base font-medium leading-tight text-ink">
                    {linked && <CheckIcon size={17} className="shrink-0 text-leaf" />}
                    <span className="first-letter:uppercase">{l.kind === "discount" ? "Discount" : (linked ?? l.name)}</span>
                  </span>
                  <span className="block text-[13px] text-muted">{l.raw}</span>
                </span>
                <span className={`shrink-0 text-[15px] font-semibold tabular-nums ${l.amount_cents < 0 ? "text-leaf" : "text-ink"}`}>{formatAmount(l.amount_cents)}</span>
              </div>
              {l.kind === "item" && (
                <select
                  value={links[i] ?? ""}
                  onChange={(e) => {
                    const v = e.target.value === "" ? null : Number(e.target.value);
                    setLinks((prev) => prev.map((x, j) => (j === i ? v : x)));
                  }}
                  aria-label={`What ${l.raw} is on the list`}
                  className="mt-1.5 min-h-10 max-w-full rounded-xl bg-page px-3 text-sm text-body"
                >
                  <option value="">Not on the list</option>
                  {candidates.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              )}
            </li>
          );
        })}
      </ul>

      {receipt.lines.length > 0 && (
        <p className={`mt-2 text-sm ${total !== null && linesDisagree(sum, total) ? "font-medium text-yolk-deep" : "text-muted"}`}>
          The lines add up to {formatSgd(sum)}
          {total !== null && linesDisagree(sum, total) ? `, but the total says ${formatSgd(total)}.` : "."}
        </p>
      )}
    </Sheet>
  );
}
