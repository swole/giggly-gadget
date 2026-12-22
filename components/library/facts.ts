"use client";

// What this phone has just changed about a recipe: pinned, rated, removed. Pages come back
// from the router's memory for a few minutes, so a card could show an old pin until the
// server is asked again; the fact recorded here wins until then.
import { useSyncExternalStore } from "react";
import { statusOf } from "@/lib/library/status";
import type { LibraryRecipe } from "@/lib/library/types";

export type Fact = { want_to_try?: boolean; rating?: number | null; removed?: boolean };
type Facts = Record<string, Fact & { at: number }>;

const EMPTY: Facts = {};
/** A little longer than the router keeps a page (next.config.ts staleTimes). */
const TTL_MS = 6 * 60 * 1000;
let facts: Facts = EMPTY;
const listeners = new Set<() => void>();

export function setFact(id: string, patch: Fact) {
  const at = Date.now();
  facts = Object.fromEntries(Object.entries(facts).filter(([, f]) => at - f.at < TTL_MS));
  facts[id] = { ...facts[id], ...patch, at };
  listeners.forEach((l) => l());
}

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

export function applyFacts(rs: LibraryRecipe[], f: Facts): LibraryRecipe[] {
  if (f === EMPTY) return rs;
  const out: LibraryRecipe[] = [];
  for (const r of rs) {
    const x = f[r.id];
    if (!x) out.push(r);
    else if (!x.removed) {
      const next = { ...r, want_to_try: x.want_to_try ?? r.want_to_try, rating: x.rating === undefined ? r.rating : x.rating };
      out.push({ ...next, status: statusOf(next, next.stats) });
    }
  }
  return out;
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

/** Each of these shows at once, saves behind, and puts things back with a reason if the save fails. */
export async function pinRecipe(id: string, value: boolean): Promise<string | null> {
  setFact(id, { want_to_try: value });
  const err = await send(`/api/recipes/${id}/want-to-try`, "POST", { value });
  if (err) setFact(id, { want_to_try: !value });
  return err;
}

export async function rateRecipe(id: string, value: number, before: number | null): Promise<string | null> {
  setFact(id, { rating: value === 0 ? null : value });
  const err = await send(`/api/recipes/${id}/rating`, "POST", { value });
  if (err) setFact(id, { rating: before });
  return err;
}

export async function removeRecipe(id: string): Promise<string | null> {
  setFact(id, { removed: true });
  const err = await send(`/api/recipes/${id}`, "DELETE");
  if (err) setFact(id, { removed: false });
  return err;
}

export async function restoreRecipe(id: string, imageUrl: string | null): Promise<string | null> {
  const err = await send(`/api/recipes/${id}`, "PUT", { image_url: imageUrl });
  if (!err) setFact(id, { removed: false });
  return err;
}
