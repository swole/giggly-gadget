"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { LibraryRecipe } from "@/lib/library/types";
import { minutesOf } from "@/lib/library/types";
import { Sheet } from "@/components/ui/Sheet";
import { Plate } from "@/components/ui/Plate";
import { DishStatus } from "./DishStatus";
import { Die } from "@/components/plan/Die";
import { PlanThisSheet, defaultSlot } from "@/components/plan/PlanThisSheet";

type Mood = "any" | "new" | "goto" | "quick";
const MOODS: [Mood, string][] = [
  ["any", "Anything"],
  ["new", "Never tried"],
  ["goto", "A go-to"],
  ["quick", "Under 30 min"],
];
const MAINS = ["Breakfast", "Lunch", "Dinner"];

function poolFor(rs: LibraryRecipe[], mood: Mood) {
  // Mains only, and nothing the household rated 2 or below.
  return rs.filter(
    (r) =>
      r.meal_type !== null &&
      MAINS.includes(r.meal_type) &&
      !(r.rating !== null && r.rating <= 2) &&
      (mood === "any" || (mood === "quick" ? (minutesOf(r) ?? 999) <= 30 : r.status === mood)),
  );
}
const draw = (pool: LibraryRecipe[], not?: string) => {
  const p = pool.length > 1 ? pool.filter((r) => r.id !== not) : pool;
  return p[Math.floor(Math.random() * p.length)] ?? null;
};

/** "What shall we have?" answered by the die. */
export function SurpriseSheet({ recipes, onClose }: { recipes: LibraryRecipe[]; onClose: () => void }) {
  const [mood, setMood] = useState<Mood>("any");
  const pool = useMemo(() => poolFor(recipes, mood), [recipes, mood]);
  const [pick, setPick] = useState<LibraryRecipe | null>(() => draw(poolFor(recipes, "any")));
  const [turn, setTurn] = useState(0);
  const [planning, setPlanning] = useState(false);
  const [planned, setPlanned] = useState<string | null>(null);

  function roll(next: Mood = mood) {
    setMood(next);
    setPick(draw(next === mood ? pool : poolFor(recipes, next), pick?.id));
    setTurn((t) => t + 1);
    setPlanned(null);
  }

  if (planning && pick)
    return (
      <PlanThisSheet
        recipeId={pick.id}
        title={pick.title}
        initialSlot={defaultSlot(pick.meal_type)}
        onClose={() => setPlanning(false)}
        onPlanned={(label) => {
          setPlanned(label);
          setPlanning(false);
        }}
      />
    );

  return (
    <Sheet title="How about this?" onClose={onClose}>
      <div className="flex flex-wrap gap-2">
        {MOODS.map(([m, label]) => (
          <button key={m} className="chip-toggle" data-on={mood === m} aria-pressed={mood === m} onClick={() => roll(m)}>
            {label}
          </button>
        ))}
      </div>
      {pick ? (
        <>
          <Link key={turn} href={`/recipes/${pick.id}`} className="animate-scan-in mt-5 block text-center">
            <span className="relative mx-auto block w-48">
              <Plate src={pick.image_url} status={pick.status} px={192} eager />
              <DishStatus r={pick} className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/3 shadow-[0_2px_6px_rgb(16_27_75/0.2)]" />
            </span>
            <span className="font-display mt-6 block text-2xl leading-tight text-ink">{pick.title}</span>
            <span className="mt-1 block text-[15px] text-muted">
              {[pick.cuisine === "Other" ? null : pick.cuisine, minutesOf(pick) ? `${minutesOf(pick)} min` : null].filter(Boolean).join(", ")}
            </span>
          </Link>
          <div className="mt-5 grid grid-cols-2 gap-3 pb-1">
            <button className="btn btn-quiet" onClick={() => roll()}>
              <Die size={18} /> Another
            </button>
            {planned ? (
              <span className="flex items-center justify-center text-center text-sm font-semibold text-leaf" role="status">
                On the plan, {planned}
              </span>
            ) : (
              <button className="btn btn-yolk" onClick={() => setPlanning(true)}>
                Plan it
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="py-10 text-center text-muted">Nothing left under that one.</p>
      )}
    </Sheet>
  );
}
