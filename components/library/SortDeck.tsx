"use client";

// One untried dish at a time: left is "not for us", right is "keep", up is "try soon".
// "Not for us" takes the recipe out of the app and puts its Notion page in the trash,
// where it can be restored for 30 days; Undo here brings it straight back.

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Plate } from "@/components/ui/Plate";
import { LeafEdge } from "@/components/ui/PageHead";
import { Yolk } from "@/components/ui/Yolk";
import { CheckIcon, ChevronLeftIcon, PinIcon, UndoIcon, XIcon } from "@/components/icons";
import { factFor } from "@/lib/library/facts";
import { pinRecipe, readFacts, removeRecipe, restoreRecipe } from "./facts";
import { readKept, writeKept } from "./kept";

export type DeckCard = { id: string; title: string; image_url: string | null; about: string; ingredients: string[] };
type Choice = "no" | "keep" | "pin";
type Done = { card: DeckCard; choice: Choice; saving: Promise<string | null>; failed?: boolean };

const FAR = 110; // px of drag that counts as a decision
const LABEL: Record<Choice, string> = { no: "Not for us", keep: "Keep", pin: "Try soon" };

export function SortDeck({ cards, fetchedAt }: { cards: DeckCard[]; fetchedAt: number }) {
  // The deck is dealt once, minus what this phone already decided; null until the phone has been asked.
  const [deck, setDeck] = useState<DeckCard[] | null>(null);
  const [done, setDone] = useState<Done[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<Choice | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    const kept = readKept();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- dealt from this phone's memory, once
    setDeck(
      cards.filter((c) => {
        const f = factFor(readFacts(), c.id, fetchedAt);
        return !kept.has(c.id) && !f?.removed && !f?.want_to_try && !f?.rating;
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const total = deck?.length ?? cards.length;
  const card = deck?.[done.length] ?? null;
  const next = deck?.[done.length + 1] ?? null;
  const tally = useMemo(() => ({ no: 0, keep: 0, pin: 0, ...Object.fromEntries((["no", "keep", "pin"] as const).map((c) => [c, done.filter((d) => d.choice === c && !d.failed).length])) }), [done]);

  function decide(choice: Choice) {
    if (!card || busy.current) return;
    busy.current = true;
    setError(null);
    setLeaving(choice);
    const c = card;
    window.setTimeout(() => {
      const kept = readKept();
      if (choice === "keep") writeKept(kept.add(c.id));
      const saving = choice === "no" ? removeRecipe(c.id, { untriedOnly: true }) : choice === "pin" ? pinRecipe(c.id, true) : Promise.resolve(null);
      void saving.then((err) => {
        if (!err) return;
        setError(`${c.title}: ${err}`);
        setDone((d) => d.map((x) => (x.card.id === c.id ? { ...x, failed: true } : x)));
      });
      setDone((d) => [...d, { card: c, choice, saving }]);
      setLeaving(null);
      setDrag(null);
      busy.current = false;
    }, 190);
  }

  async function undo() {
    const last = done[done.length - 1];
    if (!last || busy.current) return;
    busy.current = true;
    setError(null);
    // Let the first save land before reversing it, or the two can arrive in the wrong order.
    const failed = await last.saving;
    let err: string | null = null;
    if (last.choice === "keep") {
      const kept = readKept();
      kept.delete(last.card.id);
      writeKept(kept);
    } else if (!failed) {
      err = last.choice === "no" ? await restoreRecipe(last.card.id, last.card.image_url) : await pinRecipe(last.card.id, false);
    }
    if (err) setError(err);
    else setDone((d) => d.slice(0, -1));
    busy.current = false;
  }

  const act = useRef({ decide, undo });
  useEffect(() => {
    act.current = { decide, undo };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft") act.current.decide("no");
      else if (e.key === "ArrowRight") act.current.decide("keep");
      else if (e.key === "ArrowUp") act.current.decide("pin");
      else if (e.key === "Backspace") void act.current.undo();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pull: Choice | null = !drag ? null : drag.y < -FAR && Math.abs(drag.x) < FAR ? "pin" : drag.x > FAR ? "keep" : drag.x < -FAR ? "no" : null;
  const shown = leaving ?? pull;
  const at = leaving
    ? { no: "translate(-130%, 4%) rotate(-14deg)", keep: "translate(130%, 4%) rotate(14deg)", pin: "translate(0, -120%)" }[leaving]
    : drag
      ? `translate(${drag.x}px, ${drag.y}px) rotate(${drag.x / 22}deg)`
      : "none";

  return (
    <main className="flex min-h-[calc(100dvh-1px)] flex-col">
      <header className="weave weave-calm relative pb-9 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <div className="mx-auto flex max-w-md items-center gap-3 px-4">
          <Link href="/recipes?show=try" className="icon-btn btn-weave" aria-label="Back to recipes">
            <ChevronLeftIcon size={24} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl leading-tight">Keep or not?</h1>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-card/70" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done.length} aria-label="Dishes sorted">
              <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${total ? (done.length / total) * 100 : 100}%` }} />
            </div>
          </div>
          <span className="shrink-0 text-sm font-medium tabular-nums">
            {Math.min(done.length + 1, total)} of {total}
          </span>
        </div>
        <LeafEdge />
      </header>

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {deck && !card ? (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <Yolk mood={total ? "laugh" : "happy"} size={120} wobble="once" className="drop-shadow-[0_10px_14px_rgb(42_36_18/0.18)]" />
            <p className="font-display mt-4 text-3xl leading-tight text-ink">{total ? "All sorted." : "Nothing to sort."}</p>
            {done.length > 0 && (
              <p className="mt-2 text-body">
                {tally.keep} kept, {tally.pin} pinned to try, {tally.no} gone.
              </p>
            )}
            <Link href="/recipes?show=try" className="btn btn-primary mt-5">
              See what is left to try
            </Link>
          </div>
        ) : (
          <div className="relative flex-1 touch-none select-none overflow-visible pt-2">
            {next && <Card key={next.id} card={next} under />}
            {card && (
              <div
                key={card.id}
                className={`relative h-full ${drag ? "" : "transition-transform duration-200 ease-out"}`}
                style={{ transform: at }}
                onPointerDown={(e) => {
                  if (busy.current || (e.target as HTMLElement).closest("a")) return;
                  start.current = { x: e.clientX, y: e.clientY };
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                }}
                onPointerMove={(e) => {
                  if (start.current) setDrag({ x: e.clientX - start.current.x, y: Math.min(0, e.clientY - start.current.y) });
                }}
                onPointerUp={() => {
                  start.current = null;
                  if (pull) decide(pull);
                  else setDrag(null);
                }}
                onPointerCancel={() => {
                  start.current = null;
                  setDrag(null);
                }}
              >
                <Card card={card} />
                {shown && (
                  <span
                    className={`font-display absolute left-1/2 top-6 -translate-x-1/2 rounded-2xl px-5 py-2 text-2xl shadow-lg ${shown === "no" ? "bg-chilli text-white" : shown === "keep" ? "bg-brand text-white" : "bg-yolk text-ink"}`}
                  >
                    {LABEL[shown]}
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {card && (
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <button className="btn btn-danger !min-h-[3.5rem] !px-2" onClick={() => decide("no")}>
              <XIcon size={18} /> Not for us
            </button>
            <button className="btn btn-yolk !min-h-[3.5rem] !px-2" onClick={() => decide("pin")}>
              <PinIcon size={18} /> Try soon
            </button>
            <button className="btn btn-primary !min-h-[3.5rem] !px-2" onClick={() => decide("keep")}>
              <CheckIcon size={18} /> Keep
            </button>
          </div>
        )}
        <div className="flex min-h-12 items-center justify-between gap-3 pt-1">
          <p className={`min-w-0 text-sm ${error ? "text-chilli" : "text-muted"}`} role="status">
            {error ?? (done.length > 0 ? `${done[done.length - 1].card.title}: ${LABEL[done[done.length - 1].choice].toLowerCase()}` : "“Not for us” leaves the app. Notion keeps it in the trash for 30 days.")}
          </p>
          {done.length > 0 && (
            <button className="btn btn-ghost btn-sm shrink-0 !min-h-11" onClick={() => void undo()}>
              <UndoIcon size={17} /> Undo
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

function Card({ card, under = false }: { card: DeckCard; under?: boolean }) {
  return (
    <article aria-hidden={under} className={`card flex flex-col items-center justify-center overflow-hidden px-6 py-6 text-center ${under ? "absolute inset-0 top-2 scale-[0.96] opacity-60" : "h-full"}`}>
      <Plate src={card.image_url} status="new" px={224} eager className="w-52 max-w-[62vw]" />
      <h2 className="font-display mt-5 text-balance text-[1.75rem] leading-[1.1] text-ink">{card.title}</h2>
      {card.about && <p className="mt-1.5 text-[15px] text-muted">{card.about}</p>}
      {card.ingredients.length > 0 && <p className="mt-3 line-clamp-3 max-w-[34ch] text-[15px] leading-snug text-body">{card.ingredients.join(", ")}</p>}
      {!under && (
        <Link href={`/recipes/${card.id}`} className="btn btn-ghost btn-sm mt-3 !min-h-11">
          Read the recipe
        </Link>
      )}
    </article>
  );
}
