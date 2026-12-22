"use client";

import { ClockIcon } from "./icons";

/** A time in the step text. Tap it and it starts counting. */
export function TimerChip({ seconds, label, onStart }: { seconds: number; label: string; onStart: (s: number, label: string) => void }) {
  return (
    <button
      onClick={() => onStart(seconds, label)}
      aria-label={`Start a timer: ${label}`}
      className="mx-0.5 inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-yolk px-2.5 py-0.5 align-baseline font-semibold text-ink shadow-[0_2px_0_var(--color-yolk-lip)] active:translate-y-0.5 active:shadow-none"
    >
      <ClockIcon size={20} />
      {label}
    </button>
  );
}
