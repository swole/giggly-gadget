"use client";

// "How was it?" for dishes just eaten and never rated. One at a time: ratings are what
// turn a tried dish into a go-to, and the days after eating it are when anyone remembers.

import { useEffect, useState } from "react";
import Link from "next/link";
import { DAY_LONG, isoDow } from "@/lib/week";
import { factFor, stillUnrated } from "@/lib/library/facts";
import { readFacts, useFacts } from "@/components/library/facts";
import { RatingStars } from "@/components/RatingStars";
import { Plate } from "@/components/ui/Plate";

export type Unrated = { id: string; title: string; image_url: string | null; last: string };

const KEY = "gg-rate-skip-v1";
const read = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
};

export function RatePrompt({ dishes, fetchedAt: pageAt }: { dishes: Unrated[]; fetchedAt: number }) {
  // Fixed like the list below, so stars just tapped stay lit when the page behind refreshes.
  const [fetchedAt] = useState(pageAt);
  const [queue, setQueue] = useState<Unrated[] | null>(null);
  useEffect(() => {
    const skipped = new Set(read());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- this phone's memory, unknown to the server
    setQueue(stillUnrated(dishes, skipped, readFacts(), fetchedAt));
    // The list is fixed for the visit, so a dish stays put while its stars are being tapped.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const facts = useFacts(fetchedAt);
  // A dish deleted while it was being asked about is passed over; Undo brings the question back.
  const d = queue?.find((x) => !factFor(facts, x.id, fetchedAt)?.removed);
  const rated = !!factFor(facts, d?.id ?? "", fetchedAt)?.rating;
  if (!queue || !d) return null;

  function next() {
    if (!rated)
      try {
        localStorage.setItem(KEY, JSON.stringify([`${d!.id}:${d!.last}`, ...read()].slice(0, 60)));
      } catch {}
    setQueue(queue!.filter((x) => x !== d));
  }

  return (
    <section key={d.id} className="card animate-fade-in flex items-center gap-3.5 p-3" aria-label="Rate a recent dish">
      <Link href={`/recipes/${d.id}`} aria-label={`Open ${d.title}`}>
        <Plate src={d.image_url} px={76} className="w-19 shrink-0" />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-muted">{DAY_LONG[isoDow(d.last)]}. How was it?</p>
        <p className="line-clamp-2 text-base font-semibold leading-tight text-ink">{d.title}</p>
        <div className="flex items-center justify-between">
          <RatingStars recipeId={d.id} initial={null} fetchedAt={fetchedAt} compact />
          <button className="btn btn-ghost -mr-1 !px-3" onClick={next}>
            {rated ? "Done" : "Skip"}
          </button>
        </div>
      </div>
    </section>
  );
}
