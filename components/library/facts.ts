"use client";

// What this phone has just changed about a recipe: pinned, rated, removed. Pages come back
// from the router's memory, so a card could show an old pin until the server is asked again;
// the fact recorded here wins until a newer page arrives (lib/library/facts.ts).
import { useEffect, useSyncExternalStore } from "react";
import { factFor, withFact, type Fact, type Facts } from "@/lib/library/facts";
import { saveLatest } from "@/lib/library/save-latest";

const EMPTY: Facts = {};
let facts: Facts = EMPTY;
const listeners = new Set<() => void>();
/** The newest page shown here, by the server's clock. A phone running behind it must still see its own taps. */
let newestPage = 0;

function setFact(id: string, patch: Fact, at = Math.max(Date.now(), newestPage + 1)) {
  facts = withFact(facts, id, patch, at);
  listeners.forEach((l) => l());
}

export const readFacts = (): Facts => facts;

/** `fetchedAt` is serverNow() of the page they are read against. */
export function useFacts(fetchedAt: number): Facts {
  useEffect(() => {
    if (Number.isFinite(fetchedAt)) newestPage = Math.max(newestPage, fetchedAt);
  }, [fetchedAt]);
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
  return factFor(useFacts(fetchedAt), id, fetchedAt);
}

const OFFLINE = "No connection. Try again.";

type Answer = { error: string | null; said: Record<string, unknown> };

async function ask(url: string, method: string, body?: unknown): Promise<Answer> {
  try {
    const res = await fetch(url, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      keepalive: method === "DELETE", // may be the last thing sent as the app is closed
    });
    const said = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { said, error: res.ok ? null : typeof said.error === "string" ? said.error : "That did not save. Try again." };
  } catch {
    return { said: {}, error: OFFLINE };
  }
}

const send = async (url: string, method: string, body?: unknown): Promise<string | null> => (await ask(url, method, body)).error;

/** The answer may be all that was lost. Deleting twice is safe, and settles which it was. */
async function askToDelete(url: string): Promise<Answer> {
  const first = await ask(url, "DELETE");
  if (first.error !== OFFLINE) return first;
  await new Promise((r) => setTimeout(r, 1500));
  return ask(url, "DELETE");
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

/** Meals still to come of one dish. */
export type Coming = { ahead: number; next: string | null };

/** From the recipe's own page: nothing changes until the server has answered. `ahead` is how many
 *  coming meals the person was told about; with more by now it is refused, and `coming` says what there is. */
export async function deleteRecipe(id: string, ahead: number): Promise<{ error: string | null; coming?: Coming }> {
  const { error, said } = await askToDelete(`/api/recipes/${id}?ahead=${ahead}`);
  if (!error) setFact(id, { removed: true });
  return typeof said.ahead === "number" ? { error, coming: { ahead: said.ahead, next: typeof said.next === "string" ? said.next : null } } : { error };
}

/** For the sorting deck: gone at once, whatever a page fetched in the meantime says, until the
 *  server has answered. Refused if the dish turns out to have been planned, since a card shows no dates. */
export async function removeUntried(id: string): Promise<string | null> {
  setFact(id, { removed: true }, Infinity);
  const { error } = await askToDelete(`/api/recipes/${id}?untried=1`);
  setFact(id, { removed: !error });
  return error;
}

/** For the sorting deck, whose dishes were never planned: the page and the photo are all there is to bring back. */
export async function restoreRecipe(id: string, imageUrl: string | null): Promise<string | null> {
  const err = await send(`/api/recipes/${id}`, "PUT", { image_url: imageUrl });
  if (!err) setFact(id, { removed: false });
  return err;
}
