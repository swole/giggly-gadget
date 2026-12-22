"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ToastAction = { label: string; run: () => void };
export type ToastMessage = { text: string; actions?: ToastAction[] };

/** One message at a time, above the tab bar. A new one replaces the last. */
export function useToast(ms = 8000) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback(
    (t: ToastMessage | null) => {
      window.clearTimeout(timer.current);
      setToast(t);
      if (t) timer.current = window.setTimeout(() => setToast(null), ms);
    },
    [ms],
  );
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { toast, show };
}

export function Toast({ toast, onDone }: { toast: ToastMessage | null; onDone: () => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md print:hidden" role="status" aria-live="polite">
      {toast && (
        <div key={toast.text} className="on-ink animate-slide-up pointer-events-auto flex min-h-14 items-center gap-1 rounded-2xl bg-ink py-1.5 pl-4 pr-1.5 text-[15px] text-white shadow-[var(--shadow-sheet)]">
          <span className="min-w-0 flex-1 leading-snug">{toast.text}</span>
          {toast.actions?.map((a) => (
            <button
              key={a.label}
              onClick={() => {
                onDone();
                a.run();
              }}
              className="min-h-11 shrink-0 rounded-xl px-3 font-semibold text-yolk hover:bg-white/10"
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
