"use client";

import { useState } from "react";
import type { ScaleMode } from "@/lib/scale";
import { EATERS, EATERS_LABEL } from "@/lib/portions";

type Props = {
  baseServings: number | null;
  mode: ScaleMode;
  onChange: (mode: ScaleMode) => void;
};

/** Who is eating, in one row. Exact servings unfold for guests and batch cooking. */
export function ScaleControl({ baseServings, mode, onChange }: Props) {
  const [open, setOpen] = useState(mode.kind !== "eaters");
  const servings = mode.kind === "servings" ? mode.target : (baseServings ?? 2);

  return (
    <div>
      <div className="flex rounded-2xl bg-well p-1" role="group" aria-label="Who is eating">
        {EATERS.map((e) => {
          const on = mode.kind === "eaters" && mode.eaters === e;
          return (
            <button
              key={e}
              type="button"
              aria-pressed={on}
              onClick={() => {
                onChange({ kind: "eaters", eaters: e });
                setOpen(false);
              }}
              className={`min-h-11 flex-1 rounded-xl px-1 text-sm transition-colors ${on ? "bg-card font-semibold text-ink shadow-[0_1px_3px_rgb(16_27_75/0.18)]" : "font-medium text-muted"}`}
            >
              {EATERS_LABEL[e]}
            </button>
          );
        })}
      </div>
      {open ? (
        <div className="mt-2 flex items-center justify-between rounded-2xl bg-card py-1 pl-4 pr-1 shadow-[inset_0_0_0_1.5px_var(--color-line)]">
          <span className="text-[15px] text-body">
            <span className="font-semibold text-ink">{servings}</span> {servings === 1 ? "serving" : "servings"}
          </span>
          <span className="flex">
            <Step label="One serving fewer" disabled={servings <= 1} onClick={() => onChange({ kind: "servings", target: servings - 1 })}>
              −
            </Step>
            <Step label="One serving more" disabled={servings >= 40} onClick={() => onChange({ kind: "servings", target: servings + 1 })}>
              +
            </Step>
          </span>
        </div>
      ) : (
        <button type="button" onClick={() => setOpen(true)} className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-brand">
          {baseServings ? `Written for ${baseServings}. Change servings` : "Change servings"}
        </button>
      )}
    </div>
  );
}

function Step({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="icon-btn text-2xl font-medium text-brand disabled:opacity-30">
      {children}
    </button>
  );
}
