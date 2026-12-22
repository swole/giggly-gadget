"use client";

// Everything that acts on the whole week, one plain row each.

import Link from "next/link";
import { useState } from "react";
import { addDays, formatWeekRange } from "@/lib/week";
import { Sheet } from "@/components/ui/Sheet";
import { CopyIcon, PrinterIcon, SuitcaseIcon, TrashIcon } from "@/components/icons";

async function post(url: string, body: unknown): Promise<{ data: Record<string, unknown> } | { error: string }> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return res.ok ? { data } : { error: typeof data.error === "string" ? data.error : "That did not work. Try again." };
  } catch {
    return { error: "No connection. Try again." };
  }
}
const dishes = (n: unknown) => `${Number(n) || 0} ${Number(n) === 1 ? "dish" : "dishes"}`;

export function WeekSheet({
  weekOf,
  uncooked,
  tripsReady,
  onTrip,
  onChanged,
  onClose,
}: {
  weekOf: string;
  /** How many dishes "Clear the week" would take off: not cooked, today or later. */
  uncooked: number;
  tripsReady: boolean;
  onTrip: () => void;
  /** The plan changed on the server; the text goes in a toast. */
  onChanged: (text: string) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(url: string, body: unknown, say: (d: Record<string, unknown>) => string) {
    setBusy(true);
    setError(null);
    const r = await post(url, body);
    setBusy(false);
    if ("error" in r) return setError(r.error);
    onChanged(say(r.data));
    onClose();
  }

  const row = "flex min-h-14 w-full items-center gap-3.5 text-left disabled:opacity-50";
  const label = (title: string, sub?: string) => (
    <span className="min-w-0 flex-1 py-2">
      <span className="block text-base font-medium leading-tight">{title}</span>
      {sub && <span className="block text-sm text-muted">{sub}</span>}
    </span>
  );

  return (
    <Sheet title="The week" sub={formatWeekRange(weekOf)} onClose={onClose}>
      <div className="divide-y divide-line-soft pb-1 text-ink">
        <button className={row} disabled={busy} onClick={() => void run("/api/plan/copy", { from_week: addDays(weekOf, -7), to_week: weekOf }, (d) => (Number(d.copied) ? `${dishes(d.copied)} copied from last week` : "Nothing to copy into the empty meals"))}>
          <CopyIcon size={22} className="text-brand" />
          {label("Copy last week", "Only into empty meals")}
        </button>
        {tripsReady && (
          <button className={row} onClick={onTrip}>
            <SuitcaseIcon size={22} className="text-brand" />
            {label("Someone is travelling", "Cook and shop for one")}
          </button>
        )}
        <Link className={row} href={`/plan/print?week=${weekOf}`}>
          <PrinterIcon size={22} className="text-brand" />
          {label("Print for the fridge")}
        </Link>
        {uncooked > 0 &&
          (sure ? (
            <div className="py-3">
              <p className="text-[15px] text-body">Take {dishes(uncooked)} off the plan, from today on? Anything marked cooked stays.</p>
              <div className="mt-3 flex gap-3">
                <button className="btn btn-quiet flex-1" onClick={() => setSure(false)}>
                  Keep them
                </button>
                <button className="btn btn-danger flex-1" disabled={busy} onClick={() => void run("/api/plan/clear", { week_of: weekOf }, (d) => `${dishes(d.removed)} taken off the plan`)}>
                  Clear the week
                </button>
              </div>
            </div>
          ) : (
            <button className={`${row} text-chilli`} onClick={() => setSure(true)}>
              <TrashIcon size={22} />
              {label("Clear the week")}
            </button>
          ))}
      </div>
      {error && <p className="mt-2 text-sm text-chilli">{error}</p>}
    </Sheet>
  );
}
