import { statusOf } from "./status";
import type { LibraryRecipe } from "./types";

/** What this phone changed about a recipe. */
export type Fact = { want_to_try?: boolean; rating?: number | null; removed?: boolean };
/** Each with its own time: rating a dish today must not bring back last week's pin. */
type Dated = { [K in keyof Fact]?: { value: Fact[K]; at: number } };
export type Facts = Record<string, Dated>;

export function withFact(facts: Facts, id: string, patch: Fact, at: number): Facts {
  const dated = Object.fromEntries(Object.entries(patch).map(([k, value]) => [k, { value, at }])) as Dated;
  return { ...facts, [id]: { ...facts[id], ...dated } };
}

/** A fact speaks only for pages the server sent before it. Anything newer already knows, and may know better. */
export function factFor(facts: Facts, id: string, fetchedAt: number): Fact | null {
  const live = Object.entries(facts[id] ?? {}).filter(([, f]) => f && f.at > fetchedAt);
  return live.length > 0 ? (Object.fromEntries(live.map(([k, f]) => [k, f!.value])) as Fact) : null;
}

/** Dishes still worth a "How was it?": not skipped, and neither rated nor deleted on this phone since the page was fetched. */
export function stillUnrated<T extends { id: string; last: string }>(dishes: T[], skipped: Set<string>, facts: Facts, fetchedAt: number): T[] {
  return dishes.filter((d) => {
    const f = factFor(facts, d.id, fetchedAt);
    return !skipped.has(`${d.id}:${d.last}`) && !f?.rating && !f?.removed;
  });
}

export function applyFacts(rs: LibraryRecipe[], facts: Facts, fetchedAt: number): LibraryRecipe[] {
  if (Object.keys(facts).length === 0) return rs;
  const out: LibraryRecipe[] = [];
  for (const r of rs) {
    const x = factFor(facts, r.id, fetchedAt);
    if (!x) out.push(r);
    else if (!x.removed) {
      const next = { ...r, want_to_try: x.want_to_try ?? r.want_to_try, rating: x.rating === undefined ? r.rating : x.rating };
      out.push({ ...next, status: statusOf(next, next.stats) });
    }
  }
  return out;
}
