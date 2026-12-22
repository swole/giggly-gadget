"use client";

// What the shop cost, entered where the trip ends. Opened by the money chip on a shop's
// section in /grocery.
//   wet market  -> a number and a Save. Cash she fronted, which Johnny pays back.
//   supermarket -> snap the receipt (Claude reads it, the photo is dropped), or type the total.

import { useRef, useState } from "react";
import Link from "next/link";
import { downscaleImage } from "@/lib/image-downscale";
import { formatSgd, parseSgd, toCents } from "@/lib/money";
import { formatDayLong, formatWeekRange, todayInTz } from "@/lib/week";
import { isPlanner, ROLE_LABEL, type Role } from "@/lib/role";
import { expenseCents } from "@/lib/spend/summary";
import { SPEND_SHOP_LABEL, type Expense, type NewExpense, type PaidWith, type ReceiptRead, type SpendShop } from "@/lib/spend/types";
import { CameraIcon, ReceiptIcon } from "@/components/icons";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { Yolk } from "@/components/ui/Yolk";
import { ReceiptReview } from "./ReceiptReview";
import type { GroceryRow } from "@/components/GroceryList";

type Photo = { media_type: "image/jpeg"; data_base64: string };
type Mode = "list" | "amount" | "capture" | "reading" | "review";

export function SpendSheet({
  shop,
  week,
  expenses,
  rows,
  role,
  onClose,
  onSaved,
}: {
  shop: SpendShop;
  week: string;
  /** This week's expenses for this shop, oldest first. */
  expenses: Expense[];
  rows: GroceryRow[];
  role: Role | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const planner = isPlanner(role);
  const cashFirst = shop === "wet_market";
  const [mode, setMode] = useState<Mode>(expenses.length > 0 ? "list" : cashFirst ? "amount" : "capture");
  const [editing, setEditing] = useState<Expense | null>(null);
  const [amount, setAmount] = useState("");
  const [paidWith, setPaidWith] = useState<PaidWith>(cashFirst ? "cash" : "card");
  const [spentOn, setSpentOn] = useState(todayInTz());
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [receipt, setReceipt] = useState<ReceiptRead | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const cents = parseSgd(amount);
  const shopLabel = SPEND_SHOP_LABEL[shop];

  function startAmount(expense: Expense | null, initialPaidWith: PaidWith = cashFirst ? "cash" : "card") {
    setEditing(expense);
    setAmount(expense ? String(expenseCents(expense) / 100) : "");
    setPaidWith(expense ? expense.paid_with : initialPaidWith);
    setSpentOn(expense ? expense.spent_on : todayInTz());
    setError(null);
    setSure(false);
    setMode("amount");
  }

  async function save(body: NewExpense) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/spend", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setError(j.error ?? "Could not save. Try again.");
        return false;
      }
      onSaved();
      return true;
    } catch {
      setError("No connection. Try again when you have signal.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveAmount() {
    if (busy) return; // Enter twice is one amount
    if (!cents) {
      setError("Type the amount, for example 34.20");
      return;
    }
    if (editing) {
      setBusy(true);
      setError(null);
      try {
        const res = await fetch(`/api/spend/${editing.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ total_cents: cents, paid_with: paidWith, spent_on: spentOn }),
        });
        if (!res.ok) {
          const j = (await res.json().catch(() => ({}))) as { error?: string };
          setError(j.error ?? "Could not save. Try again.");
          return;
        }
        onSaved();
        setEditing(null);
        setMode("list");
      } catch {
        setError("No connection. Try again when you have signal.");
      } finally {
        setBusy(false);
      }
      return;
    }
    const ok = await save({ week_of: week, shop, total_cents: cents, paid_with: paidWith, spent_on: spentOn });
    if (ok) {
      setAmount("");
      setMode("list");
    }
  }

  async function addPhoto(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const d = await downscaleImage(file, 2200, 0.8); // till print needs more than the 1600 /add uses
      setPhotos((p) => [...p, { media_type: d.media_type, data_base64: d.data_base64 }].slice(0, 2));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function readReceipt() {
    if (photos.length === 0) return;
    setMode("reading");
    setError(null);
    try {
      const res = await fetch("/api/spend/read-receipt", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ photos, week_of: week, shop }),
      });
      const j = (await res.json().catch(() => ({}))) as { receipt?: ReceiptRead; error?: string };
      if (!res.ok || !j.receipt) {
        setError(j.error ?? "Could not read it. Try another photo, or type the total.");
        setMode("capture");
        return;
      }
      setReceipt(j.receipt);
      setPhotos([]);
      setMode("review");
    } catch {
      setError("No connection. Type the total instead.");
      setMode("capture");
    }
  }

  async function removeExpense(e: Expense) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/spend/${e.id}`, { method: "DELETE" });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string };
        setError(j.error ?? "Could not remove it. Try again.");
        return;
      }
      onSaved();
      setEditing(null);
      if (expenses.length <= 1) onClose();
      else setMode("list");
    } catch {
      setError("No connection. Try again when you have signal.");
    } finally {
      setBusy(false);
    }
  }

  const where = `${shopLabel}, ${formatWeekRange(week)}`;
  const problem = error && <p className="mt-3 text-[15px] text-chilli">{error}</p>;

  if (mode === "review" && receipt)
    return (
      <ReceiptReview
        receipt={receipt}
        rows={rows}
        week={week}
        shop={shop}
        busy={busy}
        error={error}
        onClose={onClose}
        onBack={() => {
          setReceipt(null);
          setMode("capture");
        }}
        onSave={async (payload) => {
          const ok = await save(payload);
          if (ok) {
            setReceipt(null);
            setMode("list");
          }
        }}
      />
    );

  if (mode === "reading")
    return (
      <Sheet title="Reading the receipt" sub={where} onClose={onClose}>
        <div className="flex flex-col items-center gap-3 py-8 text-[15px] text-muted">
          <Yolk mood="wow" size={84} white={false} wobble="loop" />
          <span aria-live="polite">This takes 10 to 30 seconds.</span>
        </div>
      </Sheet>
    );

  if (mode === "amount") {
    const cashMine = paidWith === "cash" && (role === "helper" || editing?.added_by === ROLE_LABEL.helper);
    return (
      <Sheet
        title={editing ? "Fix the amount" : "How much was it?"}
        sub={where}
        onClose={onClose}
        footer={
          <button onClick={() => void saveAmount()} disabled={busy || !cents} className="btn btn-primary w-full">
            {busy ? "Saving" : "Save"}
          </button>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveAmount();
          }}
        >
          <label className="amount flex items-baseline gap-2 rounded-2xl bg-page px-4 py-3">
            <span className="text-2xl font-semibold text-muted">S$</span>
            <input
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
              inputMode="decimal"
              aria-label="Amount in Singapore dollars"
              placeholder="0.00"
              className="w-full min-w-0 bg-transparent text-5xl font-semibold tabular-nums text-ink outline-none placeholder:text-line"
            />
          </label>
          <h3 className="mb-2 mt-5 text-sm font-semibold text-ink">Paid with</h3>
          <Segmented
            label="Paid with"
            options={[
              ["cash", role === "helper" ? "My cash" : "Cash"],
              ["card", "Card"],
            ]}
            value={paidWith}
            onChange={setPaidWith}
          />
          {cashMine && <p className="mt-2 text-sm text-muted">Johnny pays this back.</p>}
          <label className="mt-5 block">
            <span className="mb-2 block text-sm font-semibold text-ink">Day</span>
            <input type="date" value={spentOn} onChange={(e) => setSpentOn(e.target.value)} className="field" />
          </label>
          <button type="submit" className="sr-only" tabIndex={-1}>
            Save
          </button>
        </form>
        {problem}
        {editing && !sure && (
          <button onClick={() => setSure(true)} disabled={busy} className="btn btn-ghost mt-3 w-full text-chilli hover:bg-chilli-tint">
            Remove this {formatSgd(expenseCents(editing))}
          </button>
        )}
        {editing && sure && (
          <div className="mt-4 rounded-2xl bg-chilli-tint p-4">
            <p className="text-[15px] font-medium text-ink">Remove {formatSgd(expenseCents(editing))}? It can’t be brought back.</p>
            <div className="mt-3 flex gap-3">
              <button onClick={() => setSure(false)} className="btn btn-quiet flex-1">
                Keep it
              </button>
              <button onClick={() => void removeExpense(editing)} disabled={busy} className="btn btn-danger flex-1">
                Remove
              </button>
            </div>
          </div>
        )}
      </Sheet>
    );
  }

  if (mode === "capture")
    return (
      <Sheet title="Add the receipt" sub={where} onClose={onClose}>
        <div className="space-y-3">
          {photos.length > 0 && (
            <button onClick={() => void readReceipt()} disabled={busy} className="btn btn-primary w-full">
              Read {photos.length === 1 ? "the photo" : "both photos"}
            </button>
          )}
          {photos.length < 2 && (
            <button onClick={() => fileRef.current?.click()} className={`btn w-full ${photos.length === 0 ? "btn-primary" : "btn-quiet"}`}>
              <CameraIcon size={19} /> {photos.length === 0 ? "Take a photo" : "Add the bottom half"}
            </button>
          )}
          <button onClick={() => startAmount(null, "card")} className="btn btn-quiet w-full">
            Type the total instead
          </button>
          <p className="text-sm text-muted">
            {photos.length === 0 ? "Long receipt? Take two photos: the top, then the bottom." : `${photos.length === 1 ? "One photo" : "Two photos"} ready. Photos are read, then thrown away.`}
          </p>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            void addPhoto(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {problem}
      </Sheet>
    );

  // mode === "list"
  return (
    <Sheet
      title={`${shopLabel} this week`}
      sub={formatWeekRange(week)}
      onClose={onClose}
      footer={
        <div className="flex gap-3">
          <button onClick={() => (cashFirst ? startAmount(null) : setMode("capture"))} className="btn btn-primary flex-1">
            Add another
          </button>
          {planner && (
            <Link href={`/spend?week=${week}`} onClick={onClose} className="btn btn-quiet flex-1">
              All spending
            </Link>
          )}
        </div>
      }
    >
      <ul className="divide-y divide-line-soft">
        {expenses.map((e) => (
          <li key={e.id} className="flex items-center gap-3.5 py-3">
            <ReceiptIcon size={22} className="shrink-0 text-brand" />
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-semibold tabular-nums leading-tight text-ink">{formatSgd(expenseCents(e))}</span>
              <span className="block text-sm text-muted">{[e.merchant ?? (e.paid_with === "cash" ? "Cash" : "Card"), formatDayLong(e.spent_on), e.added_by].filter(Boolean).join(", ")}</span>
              {e.reimbursable && <span className={`block text-sm font-medium ${e.reimbursed_at ? "text-leaf" : "text-yolk-deep"}`}>{e.reimbursed_at ? "Paid back" : role === "helper" ? "Owed to you" : `Owed to ${ROLE_LABEL.helper}`}</span>}
            </span>
            <button onClick={() => startAmount(e)} className="btn btn-ghost -mr-2">
              Fix
            </button>
          </li>
        ))}
      </ul>
      {problem}
    </Sheet>
  );
}

/** Sum of one shop's expenses this week, for the chip. */
export function shopCents(expenses: Expense[]): number {
  return expenses.reduce((n, e) => n + (toCents(e.total_sgd) ?? 0), 0);
}
