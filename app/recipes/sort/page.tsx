import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SortDeck, type DeckCard } from "@/components/library/SortDeck";
import { listLibrary } from "@/lib/library/queries";
import { minutesOf } from "@/lib/library/types";
import { isPlanner } from "@/lib/role";
import { getRole } from "@/lib/role.server";
import { serverNow } from "@/lib/week";

export const metadata: Metadata = { title: "Sort recipes" };

/** Dishes nobody has tried, pinned or planned: decide on each, once. */
export default async function SortPage() {
  if (!isPlanner(await getRole())) redirect("/recipes");
  const cards: DeckCard[] = (await listLibrary())
    .filter((r) => r.status === "new" && !r.want_to_try && r.stats.times === 0)
    .map((r) => ({
      id: r.id,
      title: r.title,
      image_url: r.image_url,
      about: [r.cuisine === "Other" ? null : r.cuisine, r.meal_type, minutesOf(r) ? `${minutesOf(r)} min` : null].filter(Boolean).join(", "),
      ingredients: r.ingredients.slice(0, 8),
    }));
  return <SortDeck cards={cards} fetchedAt={serverNow()} />;
}
