"use client";

import { hotkeyDigit } from "@/lib/nav/hotkeys";
import { Sheet } from "@/components/ui/Sheet";

/**
 * The `?` card. Marked data-hotkeys="passthrough" so the number keys still work while it
 * is open: you read the digit off the card and press it, and the navigation closes it.
 */
export function ShortcutsSheet({ tabs, personLabel, onClose }: { tabs: { label: string }[]; personLabel: string; onClose: () => void }) {
  const rows: [string[], string][] = [
    ...tabs.map((t, i): [string[], string] => [[hotkeyDigit(i) ?? ""], t.label]),
    [[hotkeyDigit(tabs.length) ?? ""], `Switch person (${personLabel})`],
    [["Esc"], "Close a sheet"],
    [["←", "→"], "Cooking: step back, next step"],
    [["?"], "This card"],
  ];
  return (
    <Sheet title="Keyboard" onClose={onClose}>
      <dl className="divide-y divide-line-soft" data-hotkeys="passthrough">
        {rows.map(([keys, label]) => (
          <div key={label} className="flex items-center justify-between gap-4 py-2.5">
            <dt className="text-[15px] text-body">{label}</dt>
            <dd className="flex shrink-0 gap-1">
              {keys.map((k) => (
                <kbd key={k} className="min-w-8 rounded-lg bg-well px-2 py-1 text-center font-sans text-sm font-semibold text-ink">
                  {k}
                </kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}
