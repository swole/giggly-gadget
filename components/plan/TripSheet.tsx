"use client";

// Who is out of town. A trip is the first and the last meal someone misses. The week takes
// them out at read time (lib/plan/travel.ts), so saving or removing a trip never edits a
// planned meal.

import { useState } from "react";
import { LUNCH_PEOPLE, SLOT_LABEL, type LunchPerson, type Slot, type TripInput, type TripRow } from "@/lib/plan/types";
import { TRIP_EDGE_SLOTS, mealsMissed, parseTripInput, personName, tripRange } from "@/lib/plan/travel";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { TrashIcon } from "@/components/icons";

export function TripSheet({
  trip,
  defaults,
  onSave,
  onDelete,
  onClose,
}: {
  /** The trip being edited, or null for a new one. */
  trip: TripRow | null;
  defaults: TripInput;
  /** Resolves to an error message, or null once saved. */
  onSave: (input: TripInput) => Promise<string | null>;
  onDelete?: () => Promise<boolean>;
  onClose: () => void;
}) {
  const start = trip ?? defaults;
  const [person, setPerson] = useState<LunchPerson>(start.person);
  const [fromDate, setFromDate] = useState(start.from_date);
  const [fromSlot, setFromSlot] = useState<Slot>(start.from_slot);
  const [toDate, setToDate] = useState(start.to_date);
  const [toSlot, setToSlot] = useState<Slot>(start.to_slot);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed = parseTripInput({ person, from_date: fromDate, from_slot: fromSlot, to_date: toDate, to_slot: toSlot });
  const other = LUNCH_PEOPLE.find((p) => p !== person)!;
  const missed = parsed.ok ? mealsMissed(parsed.trip) : 0;

  async function save() {
    if (!parsed.ok) return;
    setBusy(true);
    setError(null);
    const err = await onSave(parsed.trip);
    setBusy(false);
    if (err) setError(err);
    else onClose();
  }
  async function remove() {
    if (!onDelete) return;
    setBusy(true);
    setError(null);
    const ok = await onDelete();
    setBusy(false);
    if (ok) onClose();
    else setError("Could not remove the trip. Try again.");
  }

  return (
    <Sheet
      title={trip ? "Edit the trip" : "Who is travelling?"}
      sub="Those meals cook for one, and the shopping shrinks to match."
      onClose={onClose}
      footer={
        <div className="flex gap-3">
          {onDelete && (
            <button type="button" disabled={busy} onClick={() => void remove()} className="btn btn-danger">
              <TrashIcon size={18} /> Remove
            </button>
          )}
          <button type="button" disabled={busy || !parsed.ok} onClick={() => void save()} className="btn btn-primary flex-1">
            {busy ? "Saving" : "Save trip"}
          </button>
        </div>
      }
    >
      <Segmented label="Who is travelling" options={LUNCH_PEOPLE.map((p) => [p, personName(p)] as const)} value={person} onChange={setPerson} />
      <MealField label="First meal away" date={fromDate} slot={fromSlot} onDate={setFromDate} onSlot={setFromSlot} />
      <MealField label="Last meal away" date={toDate} slot={toSlot} onDate={setToDate} onSlot={setToSlot} />
      <p className="mt-5 rounded-2xl bg-yolk-tint px-4 py-3 text-[15px] leading-relaxed text-ink" aria-live="polite">
        {parsed.ok
          ? `${personName(person)} misses ${missed} ${missed === 1 ? "meal" : "meals"}, ${tripRange(parsed.trip)}. ${personName(other)} eats alone. A meal with leftovers planned from it still cooks the usual amount.`
          : parsed.error}
      </p>
      {error && <p className="mt-3 text-sm text-chilli">{error}</p>}
    </Sheet>
  );
}

function MealField({ label, date, slot, onDate, onSlot }: { label: string; date: string; slot: Slot; onDate: (d: string) => void; onSlot: (s: Slot) => void }) {
  const id = label.toLowerCase().replace(/\s+/g, "-");
  return (
    <div className="mt-4">
      <label htmlFor={`${id}-date`} className="text-sm font-semibold text-ink">
        {label}
      </label>
      <div className="mt-1.5 flex gap-2">
        <input id={`${id}-date`} type="date" value={date} onChange={(e) => onDate(e.target.value)} className="field min-w-0 flex-1" />
        <select value={slot} onChange={(e) => onSlot(e.target.value as Slot)} className="field !w-36" aria-label={`${label}: which meal`}>
          {TRIP_EDGE_SLOTS.map((s) => (
            <option key={s} value={s}>
              {SLOT_LABEL[s]}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
