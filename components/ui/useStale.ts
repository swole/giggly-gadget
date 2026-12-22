"use client";

import { useEffect, useRef } from "react";

const shown = new Set<number>();

/**
 * Pages come back from the router's memory for a couple of minutes, which is what makes the
 * tabs instant. This asks the server again, once, whenever that is what happened.
 * `stamp` is serverNow() from the page; a stamp this phone has already shown is a memory
 * even when the phone's clock is off.
 */
export function useStale(stamp: number, refresh: () => void) {
  const run = useRef(refresh);
  useEffect(() => {
    run.current = refresh;
  });
  useEffect(() => {
    const old = shown.has(stamp) || Date.now() - stamp > 8000;
    shown.add(stamp);
    if (old) run.current();
  }, [stamp]);
}
