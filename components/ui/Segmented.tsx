"use client";

/** Pick one of a few, all in view. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T | null;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex rounded-2xl bg-well p-1" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          disabled={disabled}
          onClick={() => onChange(v)}
          className={`min-h-11 flex-1 rounded-xl px-1 text-sm transition-colors ${
            v === value ? "bg-card font-semibold text-ink shadow-[0_1px_3px_rgb(42_36_18/0.18)]" : "font-medium text-muted"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
