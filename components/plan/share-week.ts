"use client";

import type { LunchLocationRow, PlannedMeal, TripRow } from "@/lib/plan/types";
import { weekDigest } from "@/lib/plan/digest";

/**
 * Hands the week to the phone's share sheet: the menu and notes as text, plus a link to
 * Shallaine's own page. ?as=helper lets a browser that has never picked a person
 * (WhatsApp's own one, say) land as the helper. Resolves to what happened.
 */
export async function shareWeek(
  weekOf: string,
  meals: PlannedMeal[],
  byId: Record<string, { title: string }>,
  lunch: LunchLocationRow[],
  trips: TripRow[],
): Promise<"shared" | "closed" | "copied" | "failed"> {
  const url = `${window.location.origin}/week?week=${weekOf}&as=helper`;
  const text = weekDigest(weekOf, meals, byId, lunch, trips);
  if (navigator.share) {
    try {
      await navigator.share({ title: "This week’s meals", text: `${text}\n`, url });
      return "shared";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "closed";
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n\n${url}`);
    return "copied";
  } catch {
    return "failed";
  }
}
