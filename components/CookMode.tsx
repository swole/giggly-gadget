"use client";

// Cooking, one step at a time, readable from across the hob. It opens on everything to get
// out, then the steps; timers start from a tap on the time in the text.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ParsedIngredientRow, Recipe } from "@/lib/recipes";
import { requestWakeLock } from "@/lib/wake-lock";
import { renderInlineMd } from "@/lib/markdown";
import { extractIngredientTips } from "@/lib/recipe-tips";
import { annotateAmounts } from "@/lib/cook/annotate";
import { detectTimers } from "@/lib/timers";
import { canGoBack } from "@/lib/nav/back";
import { isPlanner } from "@/lib/role";
import { useRole } from "@/components/role/RoleProvider";
import { CookNote } from "@/components/kitchen/CookNote";
import { Sheet } from "@/components/ui/Sheet";
import { EmptyState, Yolk } from "@/components/ui/Yolk";
import { ChevronLeftIcon, ChevronRightIcon, SpoonIcon, XIcon } from "@/components/icons";
import { IngredientLine } from "./IngredientLine";
import { RatingStars } from "./RatingStars";
import { TimerChip } from "./TimerChip";
import { TimerTray, type ActiveTimer } from "./TimerTray";

// One AudioContext per page, created on the first timer tap (iOS only lets audio start from a gesture).
let sharedAudio: AudioContext | null = null;
type WithWebkit = typeof window & { webkitAudioContext?: typeof AudioContext };
function audio(): AudioContext | null {
  const AC = window.AudioContext || (window as WithWebkit).webkitAudioContext;
  if (!sharedAudio && AC) sharedAudio = new AC();
  void sharedAudio?.resume();
  return sharedAudio;
}

type Props = {
  recipe: Recipe;
  steps: string[];
  /** Amounts already scaled for who is eating. */
  ingredients: ParsedIngredientRow[];
  /** "Johnny only" when the amounts were scaled. */
  scaledFor: string | null;
  plannedMealId: number | null;
  note: string | null;
  fetchedAt: number;
};

type Saved = { step: number; timers: ActiveTimer[]; out: number[] };

export function CookMode({ recipe, steps, ingredients, scaledFor, plannedMealId, note, fetchedAt }: Props) {
  const router = useRouter();
  const planner = isPlanner(useRole());
  const reader = planner ? "planner" : "cook";
  // 0 is "get these out"; the method starts at 1.
  const first = ingredients.length > 0 || note ? 0 : 1;
  const [step, setStep] = useState(first);
  const [timers, setTimers] = useState<ActiveTimer[]>([]);
  const [out, setOut] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [peek, setPeek] = useState(false);
  const last = steps.length;
  const back = `/recipes/${recipe.id}${plannedMealId ? `?pm=${plannedMealId}` : ""}`;

  // Mid-cook the phone WILL go to WhatsApp or the video, and mobile browsers drop background
  // tabs freely. Keep the place (and the timers) so a reload lands back on the same step.
  const key = `gg-cook-v2-${recipe.id}:${plannedMealId ?? "solo"}`;
  const restored = useRef(false);
  useEffect(() => {
    try {
      const s = JSON.parse(sessionStorage.getItem(key) ?? "null") as Saved | null;
      if (s) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- one read of this tab's memory on mount
        setStep(Math.max(first, Math.min(last, Number(s.step) || 0)));
        setTimers(Array.isArray(s.timers) ? s.timers : []);
        setOut(Array.isArray(s.out) ? s.out : []);
      }
    } catch {}
    restored.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!restored.current || done) return;
    try {
      sessionStorage.setItem(key, JSON.stringify({ step, timers, out } satisfies Saved));
    } catch {}
  }, [key, step, timers, out, done]);

  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let gone = false;
    async function acquire() {
      const l = await requestWakeLock();
      if (gone) void l?.release();
      else lock = l;
    }
    void acquire();
    const onVis = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", onVis);
      void lock?.release();
    };
  }, []);

  const go = useCallback(
    (by: 1 | -1) => {
      setStep((i) => Math.max(first, Math.min(last, i + by)));
      window.scrollTo({ top: 0 });
    },
    [first, last],
  );
  useEffect(() => {
    if (peek || done) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight" || (e.key === " " && !(e.target as HTMLElement).closest?.("button, a"))) {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(-1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, peek, done]);

  const startTimer = useCallback((seconds: number, label: string) => {
    try {
      audio();
      navigator.vibrate?.(12);
    } catch {}
    setTimers((prev) => [...prev, { id: `${Date.now()}-${prev.length}`, label, endsAt: Date.now() + seconds * 1000, rung: false }]);
  }, []);
  const dismissTimer = useCallback((id: string) => setTimers((prev) => prev.filter((t) => t.id !== id)), []);
  const ring = useCallback((id: string) => {
    setTimers((prev) => prev.map((t) => (t.id === id ? { ...t, rung: true } : t)));
    try {
      navigator.vibrate?.([300, 120, 300, 120, 300]);
    } catch {}
    try {
      const ctx = audio();
      if (!ctx) return;
      for (const [i, hz] of [880, 1175, 880].entries()) {
        const at = ctx.currentTime + i * 0.35;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g);
        g.connect(ctx.destination);
        o.frequency.value = hz;
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
        o.start(at);
        o.stop(at + 0.32);
      }
    } catch {}
  }, []);

  async function finish() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/cook-log", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ recipe_id: recipe.id, planned_meal_id: plannedMealId }),
      });
      if (!res.ok) throw new Error();
      setDone(true);
      try {
        sessionStorage.removeItem(key);
      } catch {}
    } catch {
      setError("That did not save. Tap again.");
    } finally {
      setSaving(false);
    }
  }

  const text = steps[step - 1] ?? "";
  const rendered = useMemo(() => renderStep(annotateAmounts(text, ingredients), startTimer), [text, ingredients, startTimer]);
  const tips = useMemo(() => extractIngredientTips(recipe.instructions_md), [recipe.instructions_md]);

  // Wet hands: the whole step is a button. Left third goes back, the rest goes on.
  function onStepTap(e: React.MouseEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest("button, a")) return;
    if (window.getSelection()?.toString()) return;
    const { left, width } = e.currentTarget.getBoundingClientRect();
    go(e.clientX - left < width / 3 ? -1 : 1);
  }

  if (steps.length === 0)
    return (
      <main className="pt-16">
        <EmptyState title="No steps for this one yet.">
          <Link href={back} className="btn btn-primary mt-2">
            Back to the recipe
          </Link>
        </EmptyState>
      </main>
    );

  if (done)
    return (
      <main className="weave weave-calm flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <Yolk mood="laugh" size={168} wobble="once" className="drop-shadow-[0_18px_24px_rgb(42_29_12/0.45)]" />
        <h1 className="font-display mt-6 text-4xl">Cooked!</h1>
        <p className="mt-2 max-w-xs text-lg text-weave-soft">{recipe.title}</p>
        {planner && (
          <div className="mt-6 rounded-3xl bg-card px-6 py-4 text-ink">
            <p className="text-base font-semibold">How was it?</p>
            <RatingStars recipeId={recipe.id} initial={recipe.rating} fetchedAt={fetchedAt} />
          </div>
        )}
        <Link href="/" replace className="btn btn-yolk mt-8 !min-h-13 !px-8 !text-base">
          Back to the kitchen
        </Link>
        {/* Another pot may still be on. */}
        <div className="fixed inset-x-0 top-[env(safe-area-inset-top)] z-30 text-left text-ink">
          <TimerTray timers={timers} onDismiss={dismissTimer} onElapsed={ring} />
        </div>
      </main>
    );

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="weave weave-calm sticky top-0 z-30 px-2 pb-3 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <div className="mx-auto flex max-w-3xl items-center gap-1">
          <Link
            href={back}
            replace
            onClick={(e) => {
              // Back to where cooking was started. Going forward to the recipe would leave this page behind it, for its own Back to land on.
              if (!canGoBack()) return;
              e.preventDefault();
              router.back();
            }}
            className="icon-btn hover:bg-weave-ink/10"
            aria-label="Stop cooking"
          >
            <XIcon size={24} />
          </Link>
          <p className="min-w-0 flex-1 truncate text-center text-[15px] font-semibold">{recipe.title}</p>
          <span className="w-11 text-center text-[15px] font-semibold tabular-nums" aria-label={step === 0 ? "Getting ready" : `Step ${step} of ${last}`}>
            {step === 0 ? "" : `${step}/${last}`}
          </span>
        </div>
        <div className="mx-auto mt-1.5 flex max-w-3xl gap-1 px-2" aria-hidden>
          {steps.map((_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i < step ? "bg-brand" : "bg-card/70"}`} />
          ))}
        </div>
      </header>

      <TimerTray timers={timers} onDismiss={dismissTimer} onElapsed={ring} />

      {step === 0 ? (
        <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-32 pt-5">
          {note && <CookNote text={note} reader={reader} className="mb-5" />}
          <h1 className="font-display text-3xl leading-tight text-ink">Get these out</h1>
          {scaledFor && <p className="mt-1 text-[15px] text-muted">{scaledFor}. The amounts are already worked out.</p>}
          <ul className="card mt-3 divide-y divide-line-soft px-4">
            {ingredients.map((ing) => {
              const on = out.includes(ing.line_index);
              return (
                <li key={ing.line_index}>
                  <button
                    onClick={() => setOut(on ? out.filter((x) => x !== ing.line_index) : [...out, ing.line_index])}
                    aria-pressed={on}
                    className={`w-full list-none text-left transition-opacity ${on ? "line-through opacity-40" : ""}`}
                  >
                    <IngredientLine ing={ing} scale={1} as="div" />
                  </button>
                </li>
              );
            })}
          </ul>
          <Tips tips={tips} />
        </main>
      ) : (
        <main key={step} className="animate-fade-in mx-auto flex w-full max-w-2xl flex-1 cursor-pointer select-none flex-col justify-center px-6 pb-32 pt-8" onClick={onStepTap} aria-live="polite">
          <p className="font-display text-6xl leading-none text-brand/25" aria-hidden>
            {step}
          </p>
          <div className={`mt-4 text-pretty font-medium text-ink ${text.length > 260 ? "text-xl leading-relaxed" : text.length > 130 ? "text-2xl leading-snug" : "text-[1.75rem] leading-snug"}`}>{rendered}</div>
          {step === 1 && note && first === 1 && <CookNote text={note} reader={reader} className="mt-6" />}
        </main>
      )}

      <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-line-soft bg-card px-4 pb-[max(0.9rem,env(safe-area-inset-bottom))] pt-3">
        {error && <p className="mb-2 text-center text-[15px] text-chilli">{error}</p>}
        <div className="mx-auto flex max-w-2xl items-center gap-2.5">
          <button onClick={() => go(-1)} disabled={step === first} className="btn btn-quiet !min-h-14 !w-14 !px-0" aria-label="Step back">
            <ChevronLeftIcon size={24} />
          </button>
          {step > 0 && ingredients.length > 0 && (
            <button onClick={() => setPeek(true)} className="btn btn-quiet !min-h-14 !w-14 !px-0" aria-label="Ingredients" aria-haspopup="dialog">
              <SpoonIcon size={24} />
            </button>
          )}
          {step === last ? (
            <button onClick={() => void finish()} disabled={saving} className="btn btn-yolk !min-h-14 flex-1 !text-lg">
              {saving ? "Saving" : "Cooked it"}
            </button>
          ) : (
            <button onClick={() => go(1)} className="btn btn-primary !min-h-14 flex-1 !text-lg">
              {step === 0 ? "Start" : "Next"} <ChevronRightIcon size={22} />
            </button>
          )}
        </div>
      </footer>

      {peek && (
        <Sheet title="Ingredients" sub={scaledFor ?? undefined} onClose={() => setPeek(false)}>
          {note && <CookNote text={note} reader={reader} className="mb-3" />}
          <ul className="divide-y divide-line-soft">
            {ingredients.map((ing) => (
              <IngredientLine key={ing.line_index} ing={ing} scale={1} />
            ))}
          </ul>
          <Tips tips={tips} />
        </Sheet>
      )}
    </div>
  );
}

function Tips({ tips }: { tips: ReturnType<typeof extractIngredientTips> }) {
  if (tips.length === 0) return null;
  return (
    <ul className="mt-4 space-y-2 rounded-2xl bg-well px-4 py-3">
      {tips.map((t, i) => (
        <li key={i} className="flex gap-2.5 text-[15px] leading-snug text-body">
          <span aria-hidden className="shrink-0">
            {t.icon ?? "•"}
          </span>
          <span>{t.text}</span>
        </li>
      ))}
    </ul>
  );
}

function renderStep(text: string, onStart: (s: number, label: string) => void): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  let afterChip = false;
  const pushText = (s: string) => {
    // No floating space before punctuation right after a timer ("10 min . Pat dry").
    const clean = afterChip ? s.replace(/^\s+(?=[.,;:!?])/, "") : s;
    afterChip = false;
    if (clean) nodes.push(<span key={`s${nodes.length}`}>{renderInlineMd(clean)}</span>);
  };
  for (const t of detectTimers(text)) {
    if (t.start > cursor) pushText(text.slice(cursor, t.start));
    nodes.push(<TimerChip key={`t${nodes.length}`} seconds={t.seconds} label={t.raw} onStart={onStart} />);
    cursor = t.end;
    afterChip = true;
  }
  if (cursor < text.length) pushText(text.slice(cursor));
  return nodes;
}
