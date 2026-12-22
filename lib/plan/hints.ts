// Two small readers over a recipe body:
//   prepHints()  — "do this the night before" sentences for the kitchen's Tomorrow card
//   proteinSplit() — the "Protein 42 g / 28 g" note the heart-healthy recipes carry

const SENTENCE_RE = /[^.!\n]+(?:\.(?=\d)[^.!\n]+)*[.!]?/g;
const ACTION_RE = /\b(marinat\w*|soak\w*|brin(?:e|es|ed|ing)|refrigerat\w*|fridge|chill\w*|proof\w*|rest|thaw\w*|defrost\w*|shape|make|roast|cook)\b/i;
const WAIT_RE = /\b(marinat\w*|soak\w*|brin(?:e|es|ed|ing)|refrigerat\w*|fridge|chill\w*|proof\w*)\b/i;
const NIGHT_RE = /\b(overnight|(?:the )?(?:night|day) before|on sunday|on the weekend)\b/i;
/** Praise for leftovers, e.g. "the soup gets better overnight": nothing to do tonight. */
const PRAISE_RE = /\b(?:gets?|tastes?|is|are) (?:even )?(?:better|great)\b/i;

/** The longest wait a sentence asks for, in hours ("at least 4 hours", "8-12 hours"). */
function longestWait(s: string): number {
  return Math.max(0, ...[...s.matchAll(/(\d+(?:\.\d+)?)\+?\s*(?:[-\u2013]\s*(\d+(?:\.\d+)?)\s*)?(?:hours?|hrs?)\b/gi)].map((m) => Number(m[2] ?? m[1])));
}

/**
 * Sentences that have to happen the night before: anything "overnight", a fridge, soak or
 * marinade of four hours or more, or something to thaw. A 20-minute soak belongs to the cook
 * itself, so it stays in the method. Up to 3, plain text.
 */
export function prepHints(instructionsMd: string | null | undefined, ingredientRaws: string[] = []): string[] {
  // Ingredient lines only count when they are shoppable (start with a quantity).
  const raws = ingredientRaws.map((r) => r.replace(/^\s*(?:[-•*]\s*)/, "")).filter((r) => /^[\d½¼¾⅓⅔]/.test(r));
  const method = (instructionsMd ?? "").split("\n").filter((l) => !/^\s*>/.test(l) && !/https?:/.test(l));
  const out: string[] = [];
  for (const m of [...method, ...raws].join("\n").matchAll(SENTENCE_RE)) {
    let s = m[0]
      .replace(/^[\s#]*(?:\d+\.\s+|[-•*]\s+)?/, "")
      .replace(/\*\*|__/g, "")
      .replace(/\s+[\u2014\u2013]\s+/g, ", ")
      .replace(/\s+/g, " ")
      .trim();
    if (!ACTION_RE.test(s) || PRAISE_RE.test(s.replace(/\([^)]*\)/g, ""))) continue;
    const frozen = /^(?:thaw|defrost)\b/i.test(s) || /\bfrozen\b.*\b(?:thaw|defrost)ed\b/i.test(s);
    if (!NIGHT_RE.test(s) && !(WAIT_RE.test(s) && longestWait(s) >= 4) && !frozen) continue;
    if (s.length > 160) s = s.slice(0, 157).replace(/\s+\S*$/, "") + "…";
    if (out.some((x) => x.toLowerCase() === s.toLowerCase())) continue;
    out.push(s);
    if (out.length >= 3) break;
  }
  return out;
}

/** "Protein 42 g / 28 g" → { j: 42, l: 28 }; null when absent. */
export function proteinSplit(instructionsMd: string | null | undefined): { j: number; l: number } | null {
  if (!instructionsMd) return null;
  const m = instructionsMd.match(/protein\s*(\d+(?:\.\d+)?)\s*g\s*\/\s*(\d+(?:\.\d+)?)\s*g/i);
  if (!m) return null;
  return { j: Number(m[1]), l: Number(m[2]) };
}
