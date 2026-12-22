"use client";

import { useEffect, useState } from "react";
import { XIcon } from "./icons";

/** Wall-clock end time, so a phone that slept still shows the truth. */
export type ActiveTimer = { id: string; label: string; endsAt: number; rung: boolean };

/** Running timers, pinned under the cook header. */
export function TimerTray({ timers, onDismiss, onElapsed }: { timers: ActiveTimer[]; onDismiss: (id: string) => void; onElapsed: (id: string) => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (timers.length === 0) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      for (const x of timers) if (!x.rung && x.endsAt <= t) onElapsed(x.id);
    };
    tick();
    const i = window.setInterval(tick, 500);
    return () => window.clearInterval(i);
  }, [timers, onElapsed]);

  if (timers.length === 0) return null;
  return (
    <ul className="sticky top-[calc(env(safe-area-inset-top)+4.9rem)] z-20 mx-auto flex w-full max-w-2xl flex-wrap gap-2 px-4 pt-3" aria-label="Timers">
      {timers.map((t) => {
        const left = Math.max(0, Math.ceil((t.endsAt - now) / 1000));
        const over = left === 0;
        return (
          <li key={t.id} className={`flex items-center gap-2.5 rounded-2xl py-1 pl-4 pr-1 shadow-[var(--shadow-card)] ${over ? "giggle-loop bg-yolk text-ink" : "on-ink bg-ink text-white"}`}>
            <span className="text-xl font-semibold tabular-nums" role={over ? "alert" : undefined}>
              {over ? "Time’s up" : clock(left)}
            </span>
            <span className={`text-sm ${over ? "text-ink" : "text-white/70"}`}>{t.label}</span>
            <button onClick={() => onDismiss(t.id)} className="icon-btn" aria-label={over ? "Stop the timer" : `Cancel the ${t.label} timer`}>
              <XIcon size={20} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function clock(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
