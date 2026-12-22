// Server-side reads for the planner and kitchen. Writes go through /api/plan/* so the
// server can stamp the role.
import { supabaseAdmin } from "@/lib/supabase/server";
import type { LunchLocationRow, PlannedMeal, TripRow } from "./types";
import { addDays } from "@/lib/week";

export async function getPlannedMealsForWeek(weekOf: string): Promise<PlannedMeal[]> {
  return getPlannedMealsBetween(weekOf, addDays(weekOf, 6));
}

/** Inclusive date range. */
export async function getPlannedMealsBetween(from: string, to: string): Promise<PlannedMeal[]> {
  const supa = supabaseAdmin();
  const { data, error } = await supa
    .from("planned_meals")
    .select("*")
    .gte("planned_for", from)
    .lte("planned_for", to)
    .order("planned_for")
    .order("slot")
    .order("position");
  if (error) throw error;
  return (data ?? []) as PlannedMeal[];
}

export async function getPlannedMeal(id: number): Promise<PlannedMeal | null> {
  const supa = supabaseAdmin();
  const { data, error } = await supa.from("planned_meals").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as PlannedMeal) ?? null;
}

/** lunch_locations rows in [from, to] (inclusive). Tolerates the table not existing yet (0007 pending): returns []. */
export async function getLunchLocationsBetween(from: string, to: string): Promise<LunchLocationRow[]> {
  const supa = supabaseAdmin();
  const { data, error } = await supa.from("lunch_locations").select("*").gte("planned_for", from).lte("planned_for", to);
  if (error) {
    if (error.code === "42P01" || /lunch_locations/.test(error.message)) return [];
    throw error;
  }
  return (data ?? []) as LunchLocationRow[];
}

/** Trips that touch any day in [from, to] (inclusive). Tolerates the table not existing yet (0009 pending): returns []. */
export async function getTripsOverlapping(from: string, to: string): Promise<TripRow[]> {
  const supa = supabaseAdmin();
  const { data, error } = await supa.from("trips").select("*").lte("from_date", to).gte("to_date", from).order("from_date");
  if (error) {
    if (error.code === "42P01" || /trips/.test(error.message)) return [];
    throw error;
  }
  return (data ?? []) as TripRow[];
}

// The readiness probes answer "has the migration run?". Once true it stays true, so each server
// instance asks at most once instead of on every /plan load.
const ready = new Set<string>();

async function tableReady(table: string, column: string): Promise<boolean> {
  if (ready.has(table)) return true;
  // A real GET, not HEAD: a HEAD against a missing table comes back with no error body, which read as "ready".
  const { error } = await supabaseAdmin().from(table).select(column).limit(1);
  if (!error) ready.add(table);
  return !error;
}

/** True once migration 0009 has run (the trips table exists). The planner hides "Travelling" until then. */
export function tripsReady(): Promise<boolean> {
  return tableReady("trips", "id");
}

/** True once migration 0007 has run (the lunch_locations table exists). The planner hides the lunch pills until then. */
export function lunchLocationsReady(): Promise<boolean> {
  return tableReady("lunch_locations", "planned_for");
}
