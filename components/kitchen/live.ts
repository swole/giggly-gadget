"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { PlannedMeal } from "@/lib/plan/types";
import { todayInTz } from "@/lib/week";

/** A phone left open overnight must not keep calling yesterday "Today". */
export function useNewDay(today: string) {
  const router = useRouter();
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible" && todayInTz() !== today) router.refresh();
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    const t = window.setInterval(check, 5 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.clearInterval(t);
    };
  }, [today, router]);
}

/** Pages carry only the recipes their meals need. A meal that arrives live with a recipe
 *  this page has never heard of asks the server for it, once per recipe. */
export function useMissingRecipes(meals: PlannedMeal[], recipes: Record<string, unknown>) {
  const router = useRouter();
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const missing = meals.map((m) => m.recipe_id).filter((id): id is string => id !== null && !(id in recipes) && !asked.current.has(id));
    if (missing.length === 0) return;
    for (const id of missing) asked.current.add(id);
    router.refresh();
  }, [meals, recipes, router]);
}
