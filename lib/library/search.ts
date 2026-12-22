// Known-item search over the recipe library: title, ingredients, cuisine and tags, with
// small typos forgiven. Every typed word has to land somewhere. Results come back best
// first, with the ingredient that matched when the title alone does not explain the hit.
// Pure and tested; both the Recipes page and the plan picker use it.
import { singularize } from "@/lib/ingredients/categorize";

/** Lower-case, drop accents, and turn every run of punctuation into a single space. */
export function normalizeSearch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The typed query as words; empty when nothing meaningful was typed. */
export function searchWords(q: string): string[] {
  return normalizeSearch(q).split(" ").filter(Boolean);
}

export type Searchable = {
  title: string;
  cuisine: string | null;
  tags: string[] | null;
  /** Ingredient names. Absent on callers that never loaded them. */
  ingredients?: string[];
};

export type SearchHit<T> = { item: T; score: number; via: string | null };

/** How many typos a word of this length may carry. */
function slack(len: number): number {
  if (len <= 3) return 0;
  return len <= 6 ? 1 : 2;
}

/** Edit distance with swapped neighbours counted as one slip, giving up past `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      row.push(d);
      if (d < best) best = d;
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

/** "eggs" and "egg" are the same word to whoever typed it. */
const plural = (one: string, many: string) => many === `${one}s` || many === `${one}es`;
const sameWord = (a: string, b: string) => a === b || plural(a, b) || plural(b, a) || singularize(a) === singularize(b);

/** 0 = no match. A whole word beats the start of one, which beats the middle, which beats a typo. */
function wordScore(q: string, words: string[]): number {
  let best = 0;
  for (const w of words) {
    if (w === q) return 10;
    if (sameWord(w, q)) best = Math.max(best, 9);
    else if (w.startsWith(q)) best = Math.max(best, 8);
    else if ((q.length >= 3 || /[^a-z0-9]/.test(q)) && w.includes(q)) best = Math.max(best, 5);
  }
  if (best > 0) return best;
  const max = slack(q.length);
  if (max === 0) return 0;
  for (const w of words) {
    if (w.length < 3) continue;
    // Compare against the start of longer words too, so "brocoli" still finds "broccolini".
    const head = w.length > q.length + max ? w.slice(0, q.length + 1) : w;
    const d = Math.min(editDistance(q, w, max), head === w ? max + 1 : editDistance(q, head, max));
    if (d <= max) best = Math.max(best, 4 - d);
  }
  return best;
}

type Indexed = { title: string[]; joined: string; tags: string[]; ings: { name: string; words: string[] }[] };
const cache = new WeakMap<object, Indexed>();

function indexOf(r: Searchable): Indexed {
  const hit = cache.get(r);
  if (hit) return hit;
  const joined = normalizeSearch(r.title);
  const ix: Indexed = {
    title: joined.split(" "),
    joined,
    tags: normalizeSearch([r.cuisine ?? "", ...(r.tags ?? [])].join(" ")).split(" ").filter(Boolean),
    ings: (r.ingredients ?? []).map((name) => ({ name, words: normalizeSearch(name).split(" ").filter(Boolean) })),
  };
  cache.set(r, ix);
  return ix;
}

function scoreItem(r: Searchable, words: string[]): { score: number; via: string | null } | null {
  const ix = indexOf(r);
  let score = 0;
  let via: string | null = null;
  for (const q of words) {
    const t = wordScore(q, ix.title) * 3;
    const g = wordScore(q, ix.tags) * 1.6;
    let ing = 0;
    let ingName: string | null = null;
    for (const i of ix.ings) {
      const s = wordScore(q, i.words);
      if (s > ing) {
        ing = s;
        ingName = i.name;
      }
    }
    const best = Math.max(t, g, ing);
    if (best === 0) return null;
    // Only a dish the title does not explain needs its ingredient named.
    if (t === 0 && g < 8 && ing > 0) via ??= ingName;
    score += best;
  }
  const phrase = words.join(" ");
  if (ix.joined.startsWith(phrase)) score += 12;
  else if (words.length > 1 && ix.joined.includes(phrase)) score += 8;
  return { score, via };
}

/**
 * Best matches first; ties keep the order they came in. Typo matches only stay when
 * nothing matched exactly, so "corn" never drags in "pork".
 */
export function searchRecipes<T extends Searchable>(items: T[], query: string): SearchHit<T>[] {
  const words = searchWords(query);
  if (words.length === 0) return items.map((item) => ({ item, score: 0, via: null }));
  const hits: (SearchHit<T> & { i: number })[] = [];
  items.forEach((item, i) => {
    const s = scoreItem(item, words);
    if (s) hits.push({ item, i, ...s });
  });
  const exact = hits.filter((h) => isExact(h.item, words));
  const pool = exact.length > 0 ? exact : hits;
  return pool.sort((a, b) => b.score - a.score || a.i - b.i).map(({ item, score, via }) => ({ item, score, via }));
}

/** Every word appears somewhere in the recipe as typed, give or take a plural. */
function isExact(r: Searchable, words: string[]): boolean {
  const ix = indexOf(r);
  const hay = [ix.joined, ix.tags.join(" "), ...ix.ings.map((i) => i.words.join(" "))].join(" ");
  const all = hay.split(" ");
  return words.every((w) => hay.includes(w) || all.some((h) => sameWord(h, w)));
}
