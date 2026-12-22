"use client";

import { useState } from "react";
import { isPlanner } from "@/lib/role";
import { useRole } from "@/components/role/RoleProvider";
import { StarIcon } from "@/components/icons";
import { rateRecipe, useFact } from "@/components/library/facts";

type Props = {
  recipeId: string;
  initial: number | null;
  /** serverNow() of the page `initial` came with. */
  fetchedAt: number;
  /** Smaller stars for inline spots. */
  compact?: boolean;
};

const WORDS: Record<number, string> = { 1: "Never again", 2: "Not for us", 3: "Fine", 4: "Good, have it again", 5: "Love it" };

// Interactive rating, 1 to 5 in half-star steps. Tap a star for the full value; tap the
// same star again for the half (4 → 3.5); tap once more to clear. Writes to Supabase and Notion.
export function RatingStars({ recipeId, initial, fetchedAt, compact = false }: Props) {
  const role = useRole();
  const fact = useFact(recipeId, fetchedAt);
  const [hover, setHover] = useState(0);
  const [error, setError] = useState<string | null>(null);

  if (!isPlanner(role)) return null;
  const rating = (fact?.rating === undefined ? initial : fact.rating) ?? 0;

  async function tap(n: number) {
    const value = rating === n ? n - 0.5 || 0 : rating === n - 0.5 ? 0 : n;
    setHover(0);
    // Half a star is below the scale, so tapping the first star again clears it.
    setError(await rateRecipe(recipeId, value < 1 ? null : value, rating || null));
  }

  const display = hover || rating;
  const fillFor = (n: number): 0 | 0.5 | 1 => (display >= n ? 1 : display === n - 0.5 ? 0.5 : 0);

  return (
    <div>
      <div className="-ml-1.5 inline-flex items-center" role="group" aria-label="Rating (1 to 5, half-star steps)" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={rating === n || rating === n - 0.5}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onClick={() => void tap(n)}
            onPointerEnter={(e) => e.pointerType === "mouse" && setHover(n)}
            className={`flex items-center justify-center transition-transform active:scale-125 ${compact ? "h-10 w-9" : "h-12 w-11"} ${fillFor(n) ? "text-[#f0a900]" : "text-line"}`}
          >
            <StarIcon size={compact ? 24 : 32} fill={fillFor(n)} />
          </button>
        ))}
      </div>
      {!compact && <p className="text-sm text-muted">{display > 0 ? WORDS[Math.floor(display)] : "Tap a star. Tap it again for a half."}</p>}
      {error && <p className="text-sm text-chilli">{error}</p>}
    </div>
  );
}
