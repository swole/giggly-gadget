"use client";

import { isPlanner } from "@/lib/role";
import { useRole } from "@/components/role/RoleProvider";
import { PinIcon } from "@/components/icons";
import { pinRecipe, useFact } from "./facts";

/** Pin to try. Stars rate, pins queue. Writes to Notion, so it is the planners' alone. */
export function PinButton({
  id,
  title,
  initial,
  fetchedAt,
  variant = "icon",
  className = "",
}: {
  id: string;
  title: string;
  initial: boolean;
  /** serverNow() of the page `initial` came with. Leave it out where `initial` is already live (applyFacts). */
  fetchedAt?: number;
  variant?: "icon" | "button";
  className?: string;
}) {
  const role = useRole();
  const fact = useFact(id, fetchedAt ?? Infinity);
  if (!isPlanner(role)) return null;
  const on = fact?.want_to_try ?? initial;

  function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    void pinRecipe(id, !on);
  }

  if (variant === "button") {
    return (
      <button onClick={toggle} aria-pressed={on} className={`btn ${on ? "btn-yolk" : "btn-quiet"} ${className}`}>
        <PinIcon size={18} />
        {on ? "Pinned" : "Pin to try"}
      </button>
    );
  }
  return (
    <button
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? `Unpin ${title}` : `Pin ${title} to try`}
      className={`icon-btn ${className}`}
    >
      <span className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${on ? "bg-yolk text-ink" : "bg-card/95 text-faint shadow-[0_1px_4px_rgb(16_27_75/0.2)] hover:text-brand"}`}>
        <PinIcon size={17} />
      </span>
    </button>
  );
}
