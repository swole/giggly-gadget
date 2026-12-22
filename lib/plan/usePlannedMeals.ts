"use client";

// Live view of planned_meals for a week (planner) or a rolling window (kitchen).
// Reads arrive via Supabase Realtime; writes go through /api/plan/* so the server
// stamps added_by. Optimistic on add/remove/patch, reverts on failure, re-fetches
// after a reconnect so a phone that slept through edits heals itself.

import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { LunchLocation, LunchLocationRow, LunchPerson, NewPlannedMeal, PlannedMeal, PlannedMealPatch, Slot, TripInput, TripRow } from "./types";
import { addDays, weekMondayOf } from "@/lib/week";
import { liveReads } from "@/lib/live/reads";
import { tripOverlaps } from "./travel";

type Status = "idle" | "live" | "reconnecting";
type Loaded = { meals: PlannedMeal[]; lunch: LunchLocationRow[]; trips: TripRow[] };

export function usePlannedMeals(
  weekOf: string | null,
  initial: PlannedMeal[],
  /** For the kitchen: only keep rows inside [from, to] (inclusive). Planner leaves it undefined. */
  window?: { from: string; to: string },
  /** lunch_locations rows for the same week / window (home vs office per day + person). */
  initialLunch: LunchLocationRow[] = [],
  /** trips touching the same week / window (who is travelling, see travel.ts). */
  initialTrips: TripRow[] = [],
) {
  const [meals, setMeals] = useState<PlannedMeal[]>(() => sortMeals(initial));
  const [lunch, setLunchRows] = useState<LunchLocationRow[]>(initialLunch);
  const [trips, setTrips] = useState<TripRow[]>(() => sortTrips(initialTrips));
  const [status, setStatus] = useState<Status>("idle");
  const [reads] = useState(() => liveReads<Loaded>());
  const patchSeq = useRef<Record<number, number>>({});

  const inWindow = useCallback(
    (m: PlannedMeal) => {
      if (weekOf && m.week_of !== weekOf) return false;
      if (window && (m.planned_for < window.from || m.planned_for > window.to)) return false;
      return true;
    },
    [weekOf, window],
  );

  const upsertLocal = useCallback((m: PlannedMeal) => {
    reads.heard();
    setMeals((prev) => {
      const i = prev.findIndex((x) => x.id === m.id);
      if (i === -1) return sortMeals([...prev, m]);
      const next = prev.slice();
      next[i] = m;
      return sortMeals(next);
    });
  }, [reads]);

  /** Only if it is still on the plan: the other phone may have taken it off meanwhile. */
  const changeLocal = useCallback((m: PlannedMeal) => {
    reads.heard();
    setMeals((prev) => (prev.some((x) => x.id === m.id) ? sortMeals(prev.map((x) => (x.id === m.id ? m : x))) : prev));
  }, [reads]);

  const removeLocal = useCallback((id: number) => {
    reads.heard();
    setMeals((prev) => prev.filter((x) => x.id !== id));
  }, [reads]);

  // ---- lunch locations: the same live-state shape, keyed by day + person ----
  const lunchInWindow = useCallback(
    (r: LunchLocationRow) => {
      if (weekOf) return r.planned_for >= weekOf && r.planned_for <= addDays(weekOf, 6);
      if (window) return r.planned_for >= window.from && r.planned_for <= window.to;
      return true;
    },
    [weekOf, window],
  );
  const upsertLunchLocal = useCallback((r: LunchLocationRow) => {
    reads.heard();
    setLunchRows((prev) => [...prev.filter((x) => !(x.planned_for === r.planned_for && x.person === r.person)), r]);
  }, [reads]);
  const removeLunchLocal = useCallback((planned_for: string, person: LunchPerson) => {
    reads.heard();
    setLunchRows((prev) => prev.filter((x) => !(x.planned_for === planned_for && x.person === person)));
  }, [reads]);

  // ---- trips: whole rows keyed by id; kept while they touch the week / window ----
  const tripInWindow = useCallback(
    (t: TripRow) => {
      if (weekOf) return tripOverlaps(t, weekOf, addDays(weekOf, 6));
      if (window) return tripOverlaps(t, window.from, window.to);
      return true;
    },
    [weekOf, window],
  );
  const upsertTripLocal = useCallback((t: TripRow) => {
    reads.heard();
    setTrips((prev) => sortTrips([...prev.filter((x) => x.id !== t.id), t]));
  }, [reads]);
  const removeTripLocal = useCallback((id: number) => {
    reads.heard();
    setTrips((prev) => prev.filter((x) => x.id !== id));
  }, [reads]);

  // Anything short of a full answer keeps what is on screen: an empty plan would tell the cook there is nothing to do.
  const refetch = useCallback(async () => {
    // The kitchen's window may straddle two weeks.
    const weeks = weekOf ? [weekOf] : window ? [...new Set([weekMondayOf(window.from), weekMondayOf(window.to)])] : [];
    if (weeks.length === 0) return;
    const read = async (): Promise<Loaded | null> => {
      const all: Loaded = { meals: [], lunch: [], trips: [] };
      try {
        for (const w of weeks) {
          const res = await fetch(`/api/plan/meals?week=${w}`, { cache: "no-store" });
          if (!res.ok) return null;
          const j = (await res.json()) as { meals: PlannedMeal[]; lunch?: LunchLocationRow[]; trips?: TripRow[] };
          all.meals.push(...j.meals);
          all.lunch.push(...(j.lunch ?? []));
          all.trips.push(...(j.trips ?? []).filter((t) => !all.trips.some((x) => x.id === t.id)));
        }
      } catch {
        return null;
      }
      return all;
    };
    const within = (d: string) => !window || (d >= window.from && d <= window.to);
    await reads.refresh(read, (v) => {
      setMeals(sortMeals(v.meals.filter((m) => within(m.planned_for))));
      setLunchRows(v.lunch.filter((r) => within(r.planned_for)));
      setTrips(sortTrips(window ? v.trips.filter((t) => tripOverlaps(t, window.from, window.to)) : v.trips));
    });
  }, [weekOf, window, reads]);

  useEffect(() => {
    const supa = supabaseBrowser();
    const channelName = weekOf ? `plan:${weekOf}` : `plan:window`;
    const filter = weekOf ? { filter: `week_of=eq.${weekOf}` } : {};
    const ch = supa
      .channel(channelName)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "planned_meals", ...filter },
        (payload) => {
          if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
            const m = payload.new as PlannedMeal;
            if (inWindow(m)) upsertLocal(m);
            else removeLocal(m.id); // moved out of view
          } else if (payload.eventType === "DELETE") {
            const old = payload.old as Partial<PlannedMeal>;
            if (old.id) removeLocal(old.id);
          }
        },
      )
      .subscribe((s) => {
        if (s === "SUBSCRIBED") {
          setStatus("live");
          void refetch(); // whatever changed before this channel was listening, on a first join too
        } else if (s === "CHANNEL_ERROR" || s === "TIMED_OUT" || s === "CLOSED") {
          setStatus("reconnecting");
        }
      });
    return () => {
      supa.removeChannel(ch);
    };
  }, [weekOf, inWindow, upsertLocal, removeLocal, refetch]);

  // Second channel for lunch_locations (tiny table, no server-side filter: the window check runs here).
  // Its status is not surfaced on purpose: until migration 0007 runs the table may not exist.
  useEffect(() => {
    const supa = supabaseBrowser();
    const ch = supa
      .channel(weekOf ? `lunch:${weekOf}` : "lunch:window")
      .on("postgres_changes", { event: "*", schema: "public", table: "lunch_locations" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as Partial<LunchLocationRow>;
          if (old.planned_for && old.person) removeLunchLocal(old.planned_for, old.person);
          return;
        }
        const r = payload.new as LunchLocationRow;
        if (lunchInWindow(r)) upsertLunchLocal(r);
      })
      .subscribe();
    return () => {
      supa.removeChannel(ch);
    };
  }, [weekOf, lunchInWindow, upsertLunchLocal, removeLunchLocal]);

  // Third channel for trips (tiny table; until migration 0009 runs it may not exist, so no status).
  useEffect(() => {
    const supa = supabaseBrowser();
    const ch = supa
      .channel(weekOf ? `trips:${weekOf}` : "trips:window")
      .on("postgres_changes", { event: "*", schema: "public", table: "trips" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as Partial<TripRow>;
          if (old.id) removeTripLocal(old.id);
          return;
        }
        const t = payload.new as TripRow;
        if (tripInWindow(t)) upsertTripLocal(t);
        else removeTripLocal(t.id); // edited out of view
      })
      .subscribe();
    return () => {
      supa.removeChannel(ch);
    };
  }, [weekOf, tripInWindow, upsertTripLocal, removeTripLocal]);

  // ---- mutations (optimistic) ----

  const add = useCallback(
    async (input: NewPlannedMeal): Promise<PlannedMeal | null> => {
      const tempId = -Date.now();
      const optimistic: PlannedMeal = {
        id: tempId,
        recipe_id: input.recipe_id ?? null,
        custom_text: input.custom_text ?? null,
        planned_for: input.planned_for,
        week_of: weekMondayOf(input.planned_for),
        slot: input.slot,
        eaters: input.eaters ?? "both",
        position: 9999,
        note: input.note ?? null,
        planned_servings: null,
        added_by: null,
        added_at: new Date().toISOString(),
        cooked_at: null,
        cooked_by: null,
        leftover_of: input.leftover_of ?? null,
      };
      if (inWindow(optimistic)) upsertLocal(optimistic);
      try {
        const res = await fetch("/api/plan/meals", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        });
        if (res.status === 409) {
          const j = (await res.json()) as { meal?: PlannedMeal };
          if (j.meal) upsertLocal(j.meal);
          return j.meal ?? null;
        }
        if (!res.ok) return null;
        const j = (await res.json()) as { meal: PlannedMeal };
        upsertLocal(j.meal);
        return j.meal;
      } catch {
        return null; // offline: the optimistic row is removed in finally
      } finally {
        removeLocal(tempId);
      }
    },
    [inWindow, upsertLocal, removeLocal],
  );

  const remove = useCallback(
    async (id: number) => {
      const before = meals.find((m) => m.id === id);
      removeLocal(id);
      try {
        const res = await reads.edit(() => fetch(`/api/plan/meals/${id}`, { method: "DELETE" }));
        if (!res.ok && before) upsertLocal(before);
        return res.ok;
      } catch {
        if (before) upsertLocal(before);
        return false;
      }
    },
    [meals, reads, removeLocal, upsertLocal],
  );

  const patch = useCallback(
    async (id: number, p: PlannedMealPatch): Promise<boolean> => {
      const before = meals.find((m) => m.id === id);
      if (before) changeLocal({ ...before, ...p } as PlannedMeal);
      const seq = (patchSeq.current[id] = (patchSeq.current[id] ?? 0) + 1);
      try {
        const res = await reads.edit(() =>
          fetch(`/api/plan/meals/${id}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(p),
          }),
        );
        if (!res.ok) {
          if (before) changeLocal(before);
          return false;
        }
        const j = (await res.json()) as { meal: PlannedMeal };
        // Rapid taps: only the latest response for this row may land (an older one would flicker the eaters back).
        if (patchSeq.current[id] === seq) upsertLocal(j.meal);
        return true;
      } catch {
        if (before) changeLocal(before);
        return false;
      }
    },
    [meals, reads, upsertLocal, changeLocal],
  );

  /** Move a meal to another day / mealtime (drag and drop). Optimistic; reverts on failure and
   *  resolves to the server's reason, e.g. leftovers that would land before their meal. */
  const move = useCallback(
    async (id: number, to: { planned_for: string; slot: Slot; position: number }): Promise<{ ok: true } | { ok: false; error: string }> => {
      const before = meals.find((m) => m.id === id);
      if (!before) return { ok: false, error: "That meal is no longer on the plan." };
      changeLocal({ ...before, ...to, week_of: weekMondayOf(to.planned_for) });
      const seq = (patchSeq.current[id] = (patchSeq.current[id] ?? 0) + 1);
      try {
        const res = await reads.edit(() =>
          fetch(`/api/plan/meals/${id}`, {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(to),
          }),
        );
        const j = (await res.json().catch(() => ({}))) as { meal?: PlannedMeal; error?: string };
        if (!res.ok || !j.meal) {
          if (patchSeq.current[id] === seq) changeLocal(before);
          return { ok: false, error: j.error ?? `Could not move it (${res.status}).` };
        }
        if (patchSeq.current[id] === seq) upsertLocal(j.meal);
        return { ok: true };
      } catch {
        if (patchSeq.current[id] === seq) changeLocal(before);
        return { ok: false, error: "No connection. Try again." };
      }
    },
    [meals, reads, upsertLocal, changeLocal],
  );

  /** Home or office for one person on one day. Optimistic; reverts on failure. */
  const setLunch = useCallback(
    async (planned_for: string, person: LunchPerson, location: LunchLocation): Promise<boolean> => {
      const before = lunch.find((x) => x.planned_for === planned_for && x.person === person);
      const revert = () => (before ? upsertLunchLocal(before) : removeLunchLocal(planned_for, person));
      upsertLunchLocal({ planned_for, person, location, updated_by: null, updated_at: new Date().toISOString() });
      try {
        const res = await fetch("/api/plan/lunch", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ planned_for, person, location }),
        });
        if (!res.ok) {
          revert();
          return false;
        }
        const j = (await res.json()) as { row: LunchLocationRow };
        upsertLunchLocal(j.row);
        return true;
      } catch {
        revert();
        return false;
      }
    },
    [lunch, upsertLunchLocal, removeLunchLocal],
  );

  /** Create (no id) or edit a trip. Resolves to an error message, or null when saved. */
  const saveTrip = useCallback(
    async (input: TripInput, id?: number): Promise<string | null> => {
      try {
        const res = await fetch(id ? `/api/plan/trips/${id}` : "/api/plan/trips", {
          method: id ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(input),
        });
        const j = (await res.json().catch(() => ({}))) as { trip?: TripRow; error?: string };
        if (!res.ok || !j.trip) return j.error ?? `Could not save (${res.status})`;
        if (tripInWindow(j.trip)) upsertTripLocal(j.trip);
        else removeTripLocal(j.trip.id);
        return null;
      } catch {
        return "No connection. Try again.";
      }
    },
    [tripInWindow, upsertTripLocal, removeTripLocal],
  );

  const deleteTrip = useCallback(
    async (id: number): Promise<boolean> => {
      const before = trips.find((t) => t.id === id);
      removeTripLocal(id);
      try {
        const res = await reads.edit(() => fetch(`/api/plan/trips/${id}`, { method: "DELETE" }));
        if (!res.ok && before) upsertTripLocal(before);
        return res.ok;
      } catch {
        if (before) upsertTripLocal(before);
        return false;
      }
    },
    [trips, reads, removeTripLocal, upsertTripLocal],
  );

  return { meals, lunch, trips, status, add, remove, patch, move, setLunch, saveTrip, deleteTrip, refetch };
}

function sortTrips(ts: TripRow[]): TripRow[] {
  return ts.slice().sort((a, b) => a.from_date.localeCompare(b.from_date) || a.person.localeCompare(b.person) || a.id - b.id);
}

function sortMeals(ms: PlannedMeal[]): PlannedMeal[] {
  const slotOrder: Record<string, number> = { breakfast: 0, lunch: 1, dinner: 2, snack: 3 };
  return ms.slice().sort(
    (a, b) =>
      a.planned_for.localeCompare(b.planned_for) ||
      (slotOrder[a.slot] ?? 9) - (slotOrder[b.slot] ?? 9) ||
      a.position - b.position ||
      a.id - b.id,
  );
}
