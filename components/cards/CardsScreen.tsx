"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ScanPanel } from "./ScanPanel";
import { groupDigits } from "@/lib/cards/catalog";
import {
  cardsSnapshot,
  hiddenBuiltinsSnapshot,
  hideBuiltin,
  newCard,
  noHiddenBuiltins,
  restoreBuiltin,
  saveCustomCards,
  serverCardsSnapshot,
  subscribeCards,
} from "@/lib/cards/store";
import type { MemberCard } from "@/lib/cards/types";
import { ChevronRightIcon, PlusIcon, TrashIcon } from "@/components/icons";
import { PageHead } from "@/components/ui/PageHead";
import { Segmented } from "@/components/ui/Segmented";
import { Sheet } from "@/components/ui/Sheet";
import { EmptyState } from "@/components/ui/Yolk";

export function CardsScreen() {
  const cards = useSyncExternalStore(subscribeCards, cardsSnapshot, serverCardsSnapshot);
  const hidden = useSyncExternalStore(subscribeCards, hiddenBuiltinsSnapshot, noHiddenBuiltins);
  const [open, setOpen] = useState<MemberCard | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);

  function addCard(input: Parameters<typeof newCard>[0]) {
    const card = newCard(input);
    card.display = groupDigits(card.value);
    saveCustomCards([...cards, card]);
    setAdding(false);
    setOpen(card);
  }

  function removeCard(card: MemberCard) {
    if (card.builtin) hideBuiltin(card.id);
    else saveCustomCards(cards.filter((c) => c.id !== card.id));
  }

  return (
    <main>
      <PageHead
        title="Cards"
        sub="Tap one at the till."
        aside={
          <button onClick={() => setEditing((v) => !v)} aria-pressed={editing} className="btn btn-glass">
            {editing ? "Done" : "Edit"}
          </button>
        }
      />
      <div className="mx-auto max-w-3xl px-3 pt-1 sm:px-6">
        {cards.length === 0 ? (
          <EmptyState title="No cards on this phone yet.">Add one and it is ready at the till, with or without signal.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {cards.map((card) => (
              <li key={card.id} className="ring-inside flex items-stretch overflow-hidden rounded-[var(--radius-card)] shadow-[var(--shadow-card)]" style={{ background: card.accent, color: card.accentInk }}>
                <button onClick={() => setOpen(card)} className="flex min-w-0 flex-1 items-center gap-3 px-5 py-4 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xl font-semibold leading-tight">{card.name}</span>
                    {card.where && <span className="block truncate text-sm">{card.where}</span>}
                    <span className="mt-3 block truncate text-lg font-medium tabular-nums tracking-wide">{card.display}</span>
                  </span>
                  {!editing && <ChevronRightIcon size={22} className="shrink-0 opacity-80" />}
                </button>
                {editing && <Remove label={card.builtin ? "Hide" : "Delete"} name={card.name} onRemove={() => removeCard(card)} />}
              </li>
            ))}
          </ul>
        )}

        <button onClick={() => setAdding(true)} className="btn btn-quiet mt-4 w-full">
          <PlusIcon size={20} /> Add a card
        </button>

        {editing && hidden.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {hidden.map((card) => (
              <button key={card.id} onClick={() => restoreBuiltin(card.id)} className="chip-toggle !bg-well">
                Bring back {card.name}
              </button>
            ))}
          </div>
        )}
        <p className="mt-5 text-center text-sm text-muted">Cards you add stay on this phone only.</p>
      </div>

      {adding && <AddCardSheet onClose={() => setAdding(false)} onAdd={addCard} />}
      {open && <ScanPanel card={open} onClose={() => setOpen(null)} />}
    </main>
  );
}

/** Asks once in place, so a stray tap never loses a card. The question goes away by itself: a tapped button never blurs on an iPhone. */
function Remove({ label, name, onRemove }: { label: string; name: string; onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => setSure(false), 4000);
    return () => clearTimeout(t);
  }, [sure]);
  return (
    <button onClick={() => (sure ? onRemove() : setSure(true))} onBlur={() => setSure(false)} aria-label={sure ? `Sure? ${label} ${name}` : `${label} ${name}`} className="flex w-24 shrink-0 flex-col items-center justify-center gap-1 bg-black/20 text-sm font-semibold">
      <TrashIcon size={22} />
      {sure ? "Sure?" : label}
    </button>
  );
}

const ACCENTS = ["#1f3fc4", "#1b7a4b", "#c23b22", "#8a5a00", "#5b2a86", "#101b4b"];

function AddCardSheet({ onAdd, onClose }: { onAdd: (input: Parameters<typeof newCard>[0]) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [primary, setPrimary] = useState<MemberCard["primary"]>("barcode");
  const [accent, setAccent] = useState(ACCENTS[0]);
  const ready = !!name.trim() && !!value.trim();
  const submit = () => ready && onAdd({ name, value, label: "Member number", primary, accent });

  return (
    <Sheet
      title="New card"
      onClose={onClose}
      footer={
        <button onClick={submit} disabled={!ready} className="btn btn-primary w-full">
          Add card
        </button>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Shop" aria-label="Shop" className="field" autoFocus />
        <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Member number or phone" aria-label="Member number or phone" className="field" />
        <h3 className="!mt-5 text-sm font-semibold text-ink">What the till scans</h3>
        <Segmented
          label="What the till scans"
          options={[
            ["barcode", "Barcode"],
            ["qr", "QR code"],
            ["number", "Just the number"],
          ]}
          value={primary}
          onChange={setPrimary}
        />
        <h3 className="!mt-5 text-sm font-semibold text-ink">Colour</h3>
        <div className="flex gap-3 pb-2">
          {ACCENTS.map((a, i) => (
            <button
              key={a}
              type="button"
              aria-label={`Colour ${i + 1}`}
              aria-pressed={accent === a}
              onClick={() => setAccent(a)}
              className={`h-11 w-11 rounded-full transition-transform ${accent === a ? "scale-110 ring-3 ring-yolk ring-offset-2" : ""}`}
              style={{ background: a }}
            />
          ))}
        </div>
        <button type="submit" className="sr-only" tabIndex={-1}>
          Add card
        </button>
      </form>
    </Sheet>
  );
}
