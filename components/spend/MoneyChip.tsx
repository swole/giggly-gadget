"use client";

// The money button on a shop's heading in the shopping list. Quiet while the shop still has
// items to tick, yolk once it is ticked through with nothing logged (the one nudge, at the
// one moment it makes sense), and the amount itself once there is one.

import { formatSgd } from "@/lib/money";
import { SPEND_SHOP_LABEL, type SpendShop } from "@/lib/spend/types";
import { CoinsIcon } from "@/components/icons";

export function MoneyChip({ shop, cents, count, nudge, onClick }: { shop: SpendShop; cents: number; count: number; /** That shop is fully ticked and nothing is logged yet. */ nudge: boolean; onClick: () => void }) {
  const has = count > 0;
  const name = SPEND_SHOP_LABEL[shop];
  return (
    <button
      onClick={onClick}
      aria-label={has ? `${name} spend, ${formatSgd(cents)}` : `Add what the ${name.toLowerCase()} cost`}
      className={`btn tabular-nums ${nudge && !has ? "btn-yolk" : "btn-ghost -mr-2 !px-2.5"}`}
    >
      <CoinsIcon size={18} />
      {has ? formatSgd(cents) : nudge ? "How much?" : "Add cost"}
    </button>
  );
}
