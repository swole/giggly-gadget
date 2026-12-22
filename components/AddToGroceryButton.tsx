"use client";

import { useState } from "react";
import type { Eaters } from "@/lib/portions";
import { BasketIcon, CheckIcon } from "@/components/icons";

type Props = {
  recipeId: string;
  scaleFactor: number;
  /** Household mode: server applies the per-category split instead of scale_factor. */
  eaters?: Eaters;
};

/** The list already follows the plan by itself. This is for a dish that is not on the plan. */
export function AddToGroceryButton({ recipeId, scaleFactor, eaters }: Props) {
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");

  async function add() {
    setState("loading");
    try {
      const res = await fetch("/api/grocery/add", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ recipe_id: recipeId, scale_factor: scaleFactor, eaters }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setState("done");
      setTimeout(() => setState("idle"), 3000);
    } catch {
      setState("error");
      setTimeout(() => setState("idle"), 3000);
    }
  }

  return (
    <button onClick={add} disabled={state === "loading" || state === "done"} aria-live="polite" className={`btn btn-ghost mt-2 -ml-2 disabled:!opacity-100 ${state === "done" ? "!text-leaf" : ""}`}>
      {state === "done" ? <CheckIcon size={18} /> : <BasketIcon size={18} />}
      {state === "loading" ? "Adding" : state === "done" ? "On this week’s list" : state === "error" ? "Did not work. Try again" : "Add to this week’s groceries"}
    </button>
  );
}
