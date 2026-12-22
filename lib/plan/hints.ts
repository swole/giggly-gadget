// Two small readers over a recipe body:
//   prepHints()  — "do this the night before" sentences for the kitchen's Tomorrow card
//   proteinSplit() — the "Protein 42 g / 28 g" note the heart-healthy recipes carry

const SENTENCE_RE = /[^.!\n]+(?:\.(?=\d)[^.!\n]+)*[.!]?/g;
/** Work a cook does that then has to wait. */
const JOB_RE = /\b(marinat\w*|soak\w*|brin(?:e|es|ed|ing)|cur(?:e|ed|ing)|refrigerat\w*|chill(?:s|ed|ing)?|proof\w*|thaw\w*|defrost\w*)\b/i;
/** Of those, the ones that can run to days. Anything else counted in days is how long it keeps. */
const LONG_RE = /\b(marinat\w*|soak\w*|brin(?:e|es|ed|ing)|cur(?:e|ed|ing)|proof\w*)\b/i;
const FRIDGE_RE = /\bfridge\b/i;
const NIGHT_RE = /\b(overnight|(?:night|day|evening) before|on sunday|on the weekend)\b/i;
/** Praise and storage, e.g. "the soup gets better overnight", "keeps overnight": nothing to do tonight. */
const PRAISE_RE = /\b(?:gets?|tastes?|is|are) (?:even )?(?:better|great)\b|\b(?:keeps?|lasts?)\b/i;
const NO_THAW_RE = /\b(?:no need to|don[’']?t|do not|without|never) (?:\w+ )?(?:thaw|defrost)/i;

const WORDS: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12 };
const num = (s: string) => WORDS[s.toLowerCase()] ?? Number(s);

/** The longest wait a sentence asks for, in hours: "at least 4 hours", "8-12 hours", "8h", "a day". */
function longestWait(s: string): number {
  const days = LONG_RE.test(s);
  const N = `(\\d+(?:\\.\\d+)?|${Object.keys(WORDS).join("|")})`;
  const re = new RegExp(`\\b${N}\\+?(?:\\s*(?:[-\\u2013]|to)\\s*${N})?\\s*(hours?|hrs?|h|days?)\\b`, "gi");
  return Math.max(0, ...[...s.matchAll(re)].map((m) => num(m[2] ?? m[1]) * (!/^d/i.test(m[3]) ? 1 : days ? 24 : 0)));
}

/** Does this sentence have to happen the night before? */
function isForTonight(s: string): boolean {
  const job = JOB_RE.test(s);
  if (!job && PRAISE_RE.test(s.replace(/\([^)]*\)/g, ""))) return false;
  if (NIGHT_RE.test(s)) return true;
  if ((job || FRIDGE_RE.test(s)) && longestWait(s) >= 4) return true;
  return !NO_THAW_RE.test(s) && (/^(?:thaw|defrost)\b/i.test(s) || (/\bfrozen\b/i.test(s) && /\b(?:thaw|defrost)/i.test(s)));
}

/**
 * Sentences that have to happen the night before: anything "overnight" or "the night before",
 * a fridge, soak or marinade of four hours or more, or something to thaw. A 20-minute soak
 * belongs to the cook itself, so it stays in the method. Up to 3, plain text.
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
    if (!isForTonight(s)) continue;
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
