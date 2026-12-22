"use client";

// What this phone has just changed about a recipe: pinned, rated, removed. Pages come back
// from the router's memory, so a card could show an old pin until the server is asked again;
// the fact recorded here wins until a newer page arrives (lib/library/facts.ts).
import { useSyncExternalStore } from "react";
import { factFor, type Fact, type Facts } from "@/lib/library/facts";
import { saveLatest } from "@/lib/library/save-latest";

const EMPTY: Facts = {};
let facts: Facts = EMPTY;
const listeners = new Set<() => void>();

function setFact(id: string, patch: Fact) {
  facts = { ...facts, [id]: { ...facts[id], ...patch, at: Date.now() } };
  listeners.forEach((l) => l());
}

export const readFacts = (): Facts => facts;

export function useFacts(): Facts {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => facts,
    () => EMPTY,
  );
}

/** For a page that was fetched at `fetchedAt` (serverNow()). */
export function useFact(id: string, fetchedAt: number): Fact | null {
  return factFor(useFacts(), id, fetchedAt);
}

async function send(url: string, method: string, body?: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.ok) return null;
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    return j.error ?? "That did not save. Try again.";
  } catch {
    return "No connection. Try again.";
  }
}

/** Each of these shows at once, saves behind, and puts things back with a reason if the save fails.
 *  The outcome is recorded again when it lands, so a page fetched while it was on its way loses to it. */
export function pinRecipe(id: string, value: boolean): Promise<string | null> {
  setFact(id, { want_to_try: value });
  return saveLatest(`pin:${id}`, value, !value, (v) => send(`/api/recipes/${id}/want-to-try`, "POST", { value: v }), (v) => setFact(id, { want_to_try: v }));
}

export function rateRecipe(id: string, value: number | null, before: number | null): Promise<string | null> {
  setFact(id, { rating: value });
  return saveLatest(`rate:${id}`, value, before, (v) => send(`/api/recipes/${id}/rating`, "POST", { value: v ?? 0 }), (v) => setFact(id, { rating: v }));
}

export async function removeRecipe(id: string): Promise<string | null> {
  setFact(id, { removed: true });
  const err = await send(`/api/recipes/${id}`, "DELETE");
  setFact(id, { removed: !err });
  return err;
}

export async function restoreRecipe(id: string, imageUrl: string | null): Promise<string | null> {
  const err = await send(`/api/recipes/${id}`, "PUT", { image_url: imageUrl });
  if (!err) setFact(id, { removed: false });
  return err;
}
