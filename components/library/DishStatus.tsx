import type { LibraryRecipe } from "@/lib/library/types";
import { DAY_SHORT, isoDow } from "@/lib/week";

/** Where a dish stands, in a few words: "Never tried", "First time Wed", "Planned 3×". */
export function statusText(r: Pick<LibraryRecipe, "status" | "stats">): string {
  if (r.status === "new") return r.stats.next ? `First time ${DAY_SHORT[isoDow(r.stats.next)]}` : "Never tried";
  return r.stats.times > 0 ? `Planned ${r.stats.times}×` : "Tried";
}

/** The tag that sits on a plate's lower edge, or at the end of a row. */
export function DishStatus({ r, className = "" }: { r: Pick<LibraryRecipe, "status" | "stats">; className?: string }) {
  const look =
    r.status === "new"
      ? "bg-card text-brand outline-dashed outline-[1.5px] -outline-offset-[1.5px] outline-[#7f95da]"
      : r.status === "goto"
        ? "bg-yolk text-ink"
        : "bg-brand text-white";
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums ${look} ${className}`}>
      {statusText(r)}
    </span>
  );
}
