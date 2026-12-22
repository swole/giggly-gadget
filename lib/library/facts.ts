import { statusOf } from "./status";
import type { LibraryRecipe } from "./types";

/** What this phone changed about a recipe, and when. */
export type Fact = { want_to_try?: boolean; rating?: number | null; removed?: boolean };
export type Facts = Record<string, Fact & { at: number }>;

/** A fact speaks only for pages the server sent before it. Anything newer already knows, and may know better. */
export function factFor(facts: Facts, id: string, fetchedAt: number): Fact | null {
  const f = facts[id];
  return f && f.at > fetchedAt ? f : null;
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
