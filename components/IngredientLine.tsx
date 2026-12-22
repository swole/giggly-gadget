import type { ParsedIngredientRow } from "@/lib/recipes";
import { renderQty } from "@/lib/scale";

/** One ingredient: the amount in its own column, so a glance down the left edge is the shopping. */
export function IngredientLine({ ing, scale, as: Tag = "li" }: { ing: ParsedIngredientRow; scale: number; as?: "li" | "div" }) {
  if (!ing.scalable && !ing.to_taste) {
    return <Tag className="py-2.5 text-[15px] leading-snug text-body">{ing.raw.replace(/^[-•*]\s+/, "")}</Tag>;
  }
  const qMin = ing.qty_min === null ? null : ing.qty_min * scale;
  const qMax = ing.qty_max === null ? null : ing.qty_max * scale;
  const qty = ing.to_taste || qMin === null ? "" : qMax === null || qMax === qMin ? renderQty(qMin) : `${renderQty(qMin)}–${renderQty(qMax)}`;
  return (
    <Tag className="flex items-baseline gap-3 py-2.5 text-base leading-snug">
      <span className="w-[4.75rem] shrink-0 text-right">
        {ing.to_taste ? (
          <span className="text-sm text-muted">to taste</span>
        ) : (
          <>
            <span className="font-semibold tabular-nums text-brand">{qty}</span>
            {ing.unit && <span className="ml-1 text-sm text-muted">{ing.unit}</span>}
          </>
        )}
      </span>
      <span className="min-w-0 text-ink">
        {ing.name}
        {ing.modifier && <span className="text-muted">, {ing.modifier}</span>}
        {ing.optional && <span className="text-sm text-muted"> (optional)</span>}
      </span>
    </Tag>
  );
}
