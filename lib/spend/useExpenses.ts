"use client";

// The week's spend on a phone: starts from the server's snapshot, refetches the week (items
// included) whenever any expense changes (Realtime publishes `expenses` only), and when the
// phone wakes. Unfiltered on purpose: "owed" spans weeks, so a payback marked on /spend must
// reach the helper's /grocery banner too. The table is a few rows a week.

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { liveReads } from "@/lib/live/reads";
import type { SpendState, SpendWeek } from "./types";

export function useExpenses(initial: SpendState) {
  const [state, setState] = useState<SpendWeek>({ week_of: initial.week_of, expenses: initial.expenses, owed: initial.owed });
  const { ready, week_of: week } = initial;

  const [reads] = useState(() => liveReads<SpendWeek>());

  const refresh = useCallback(async () => {
    if (!ready) return;
    await reads.refresh(async () => {
      try {
        const res = await fetch(`/api/spend?week=${week}`, { cache: "no-store" });
        return res.ok ? ((await res.json()) as SpendWeek) : null;
      } catch {
        return null; // offline in the shop: keep what we have
      }
    }, setState);
  }, [ready, week, reads]);

  useEffect(() => {
    if (!ready) return;
    const supa = supabaseBrowser();
    const ch = supa
      .channel(`expenses:${week}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "expenses" }, () => {
        reads.heard();
        void refresh();
      })
      // Ask again once it is listening. A read that failed on a bad signal must not leave a
      // logged cost looking unlogged: it would be logged, and paid back, twice.
      .subscribe((s) => {
        if (s === "SUBSCRIBED") void refresh();
      });
    const onVis = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      supa.removeChannel(ch);
    };
  }, [ready, week, refresh, reads]);

  return { ...state, ready, refresh };
}
