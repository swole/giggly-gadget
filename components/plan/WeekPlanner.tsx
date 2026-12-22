"use client";

// The week, for the two people who plan it (Shallaine has her own page, /week).
// Days are stacked, each with its mealtimes. Sunday is folded away as the rest day, days
// already gone fold up too, and the snack row only shows when it is used.
//
// Drag and drop (@dnd-kit/core): every meal is draggable, every mealtime row is a drop
// target. A mouse drags after 6 px; a finger presses and holds for 250 ms first, so a
// swipe across the week still scrolls it. lib/plan/move.ts decides whether a drop is
// allowed; the lifted meal says where it would land before you let go.

import Link from "next/link";
import { createPortal } from "react-dom";
import { useMemo, useState, useSyncExternalStore, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import type { LunchLocationRow, NewPlannedMeal, PlannedMeal, Slot, TripInput, TripRow } from "@/lib/plan/types";
import { mealTitle, SLOT_LABEL } from "@/lib/plan/types";
import { lunchAway, packNote } from "@/lib/plan/lunch";
import { dayChipText, leftoverSources, mealLabel, mealTravel, travelOnDay, travellersAt, tripSummary, type MealTravel } from "@/lib/plan/travel";
import { usePlannedMeals } from "@/lib/plan/usePlannedMeals";
import { EATERS_LABEL } from "@/lib/portions";
import { addDays, DAY_SHORT, formatDayLabel, formatWeekRange, isoDow, weekDates, weekMondayOf } from "@/lib/week";
import { ROLE_LABEL, type Role } from "@/lib/role";
import type { LibraryRecipe } from "@/lib/library/types";
import { useRole } from "@/components/role/RoleProvider";
import { ChevronLeftIcon, ChevronRightIcon, DotsIcon, EyeIcon, NoteIcon, PlusIcon, ShareIcon, SuitcaseIcon } from "@/components/icons";
import { applyFacts } from "@/lib/library/facts";
import { useFacts } from "@/components/library/facts";
import { CookNote } from "@/components/kitchen/CookNote";
import { PageHead } from "@/components/ui/PageHead";
import { Plate } from "@/components/ui/Plate";
import { Toast, useToast, type ToastAction } from "@/components/ui/Toast";
import { useStale } from "@/components/ui/useStale";
import { useMissingRecipes } from "@/components/kitchen/live";
import { EmptyState } from "@/components/ui/Yolk";
import { RecipePickerSheet } from "./RecipePickerSheet";
import { MealSheet } from "./MealSheet";
import { WeekSheet } from "./WeekSheet";
import { RandomizeSheet, loadSavedTheme, type RollScope } from "./RandomizeSheet";
import { TripSheet } from "./TripSheet";
import { shareWeek } from "./share-week";
import { useNewDay } from "@/components/kitchen/live";
import { Die } from "./Die";
import { weekConstraintStatus, type ConstraintStatus, type ProteinClass } from "@/lib/plan/constraints";
import { checkMove, nextPosition, type MoveCheck, type MoveTarget } from "@/lib/plan/move";

const VISIBLE_SLOTS: Slot[] = ["breakfast", "lunch", "dinner"];

const mealDragId = (id: number) => `meal:${id}`;
const slotDropId = (day: string, slot: Slot) => `slot:${day}:${slot}`;

// A drag that ends where it started must not also count as a tap on the recipe link.
// dnd-kit stops the click's propagation but not its default, and a Next <Link> whose
// onClick never runs falls back to a full page load.
let lastDropAt = 0;
function swallowClickAfterDrop(e: ReactMouseEvent) {
  if (Date.now() - lastDropAt < 400) {
    e.preventDefault();
    e.stopPropagation();
  }
}

const subscribeNothing = () => () => {};
/** False during server render, true in the browser: the drag overlay portals to <body>. */
function useIsClient() {
  return useSyncExternalStore(subscribeNothing, () => true, () => false);
}

/** A new trip starts on the first day of the viewed week that has not passed, for the person holding the phone. */
function newTripDefaults(role: Role | null, weekOf: string, today: string): TripInput {
  const start = today > weekOf && today <= addDays(weekOf, 6) ? today : weekOf;
  return { person: role === "lydia" ? "lydia" : "johnny", from_date: start, from_slot: "breakfast", to_date: addDays(start, 3), to_slot: "dinner" };
}

const asNew = (m: PlannedMeal): NewPlannedMeal => ({
  planned_for: m.planned_for,
  slot: m.slot,
  recipe_id: m.recipe_id,
  custom_text: m.custom_text,
  eaters: m.eaters,
  note: m.note,
  leftover_of: m.leftover_of,
});

/** The recipe page scales to how much gets cooked (a leftover source keeps its usual amount). */
const hrefFor = (m: PlannedMeal, t: MealTravel) => (m.recipe_id === null ? null : `/recipes/${m.recipe_id}?eaters=${t.cook ?? m.eaters}&pm=${m.id}`);

export function WeekPlanner({
  weekOf,
  today,
  initialMeals,
  initialLunch,
  lunchReady,
  initialTrips,
  tripsReady,
  recipes: fromServer,
  classByRecipe,
  proteinByRecipe,
  fetchedAt,
}: {
  weekOf: string;
  today: string;
  initialMeals: PlannedMeal[];
  initialLunch: LunchLocationRow[];
  /** False until migration 0007 exists in this database: lunch places stay hidden. */
  lunchReady: boolean;
  initialTrips: TripRow[];
  /** False until migration 0009 exists: travelling stays hidden. */
  tripsReady: boolean;
  recipes: LibraryRecipe[];
  classByRecipe: Record<string, ProteinClass[]>;
  proteinByRecipe: Record<string, { j: number; l: number }>;
  fetchedAt: number;
}) {
  const role = useRole();
  const facts = useFacts(fetchedAt);
  const recipes = useMemo(() => applyFacts(fromServer, facts, fetchedAt), [fromServer, facts, fetchedAt]);
  const { meals, lunch, trips, status, add, remove, patch, move, setLunch, saveTrip, deleteTrip, refetch } = usePlannedMeals(weekOf, initialMeals, undefined, initialLunch, initialTrips);
  useStale(fetchedAt, () => void refetch());
  useNewDay(today);
  const rails = useMemo(() => weekConstraintStatus(meals, classByRecipe), [meals, classByRecipe]);
  const withLeftovers = useMemo(() => leftoverSources(meals), [meals]);
  const [tripSheet, setTripSheet] = useState<{ trip: TripRow | null } | null>(null);
  const [picker, setPicker] = useState<{ day: string; slot: Slot } | null>(null);
  const [openMeal, setOpenMeal] = useState<number | null>(null);
  const [weekSheet, setWeekSheet] = useState(false);
  const [rollSheet, setRollSheet] = useState<RollScope | null>(null);
  const [showSnacks, setShowSnacks] = useState(false);
  const [showSunday, setShowSunday] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [justRolled, setJustRolled] = useState<Set<number>>(new Set());
  const { toast, show } = useToast();

  // Names the meals, so a dish deleted on this phone stays in until the plan has been read again.
  const byId = useMemo(() => Object.fromEntries([...fromServer, ...recipes].map((r) => [r.id, r])) as Record<string, LibraryRecipe>, [fromServer, recipes]);
  useMissingRecipes(meals, byId);
  const travelOf = (m: PlannedMeal) => mealTravel(m, trips, withLeftovers.has(m.id));
  const say = (text: string, ...actions: ToastAction[]) => show({ text, actions });

  function flash(ids: number[]) {
    setJustRolled(new Set(ids));
    setTimeout(() => setJustRolled(new Set()), 1200);
  }

  /** Swap one meal for another idea in the same slot, under the last theme used. */
  async function swap(m: PlannedMeal, original: NewPlannedMeal) {
    let j: { added?: PlannedMeal[]; error?: string };
    try {
      const res = await fetch("/api/plan/randomize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ week_of: weekOf, filters: loadSavedTheme(), replace_ids: [m.id] }),
      });
      j = (await res.json().catch(() => ({}))) as typeof j;
      if (!res.ok) return say(j.error ?? "Could not swap it. Try again.");
    } catch {
      return say("No connection. Try again.");
    }
    const added = j.added?.[0];
    if (!added) {
      await add(original); // the roll took it off but found nothing: put it straight back
      void refetch();
      return say(`Nothing else fits the last theme, so ${original.recipe_id === m.recipe_id ? "it stays" : "the first dish is back"}.`);
    }
    void refetch();
    flash([added.id]);
    say(
      `Swapped for ${mealTitle(added, byId)}`,
      { label: "Again", run: () => void swap(added, original) },
      { label: "Put back", run: () => void remove(added.id).then(() => add(original)) },
    );
  }

  async function removeWithUndo(m: PlannedMeal) {
    if (await remove(m.id)) say(`${mealTitle(m, byId)} is off the plan`, { label: "Undo", run: () => void add(asNew(m)) });
    else say("Could not remove it. Try again.");
  }

  async function saveNote(m: PlannedMeal, note: string | null) {
    const before = m.note;
    if (!(await patch(m.id, { note }))) return say("The note did not save.", { label: "Try again", run: () => void saveNote(m, note) });
    say(note ? `Saved. ${ROLE_LABEL.helper} can read it now.` : "Note removed", { label: "Undo", run: () => void patch(m.id, { note: before }) });
  }

  async function share() {
    const r = await shareWeek(weekOf, meals, byId, lunch, trips);
    if (r === "copied") say(`Copied. Paste it to ${ROLE_LABEL.helper}.`);
    if (r === "failed") say("Could not copy it from this browser.");
  }

  // ---- drag and drop ----
  const isClient = useIsClient();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Phones: press and hold first, so a swipe that starts on a meal still scrolls the week.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  );
  const [dragId, setDragId] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<MoveTarget | null>(null);
  const dragMeal = dragId === null ? null : (meals.find((m) => m.id === dragId) ?? null);
  const dropCheck = (to: MoveTarget): MoveCheck | null => (dragMeal ? checkMove(dragMeal, to, meals) : null);
  const overCheck = dragOver ? dropCheck(dragOver) : null;
  const dragCaption =
    dragOver && overCheck && !(overCheck.ok && overCheck.same)
      ? overCheck.ok
        ? { ok: true, text: `Move to ${mealLabel(dragOver.planned_for, dragOver.slot)}` }
        : { ok: false, text: overCheck.message }
      : null;

  const mealOf = (dragData: unknown) => {
    const id = (dragData as { mealId?: number } | undefined)?.mealId;
    return id === undefined ? undefined : meals.find((m) => m.id === id);
  };
  const targetOf = (dropData: unknown) => (dropData as MoveTarget | undefined) ?? null;

  function onDragStart(e: DragStartEvent) {
    const m = mealOf(e.active.data.current);
    if (!m) return;
    setDragId(m.id);
    setDragOver(null);
    try { navigator.vibrate?.(10); } catch {}
  }
  function onDragOver(e: DragOverEvent) {
    setDragOver(targetOf(e.over?.data.current));
  }
  function endDrag() {
    lastDropAt = Date.now();
    setDragId(null);
    setDragOver(null);
  }
  async function onDragEnd(e: DragEndEvent) {
    endDrag();
    const m = mealOf(e.active.data.current);
    const to = targetOf(e.over?.data.current);
    if (!m || !to) return;
    const check = checkMove(m, to, meals);
    if (check.ok && check.same) return;
    if (!check.ok) return say(check.message);
    const from = { planned_for: m.planned_for, slot: m.slot, position: m.position };
    flash([m.id]);
    const res = await move(m.id, { ...to, position: nextPosition(meals, m.id, to) });
    if (!res.ok) return say(res.error);
    say(`Moved to ${mealLabel(to.planned_for, to.slot)}`, {
      label: "Undo",
      run: () => {
        flash([m.id]);
        void move(m.id, from).then((back) => !back.ok && say(back.error));
      },
    });
  }

  // Screen-reader lines in words (dnd-kit's defaults read "draggable item meal:12").
  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      const m = mealOf(active.data.current);
      return m ? `Picked up ${mealTitle(m, byId)}.` : undefined;
    },
    onDragOver: ({ over }) => {
      const to = targetOf(over?.data.current);
      return to ? `Over ${mealLabel(to.planned_for, to.slot)}.` : undefined;
    },
    onDragEnd: ({ active, over }) => {
      const m = mealOf(active.data.current);
      const to = targetOf(over?.data.current);
      if (!m) return undefined;
      if (!to) return `${mealTitle(m, byId)} stays on ${mealLabel(m.planned_for, m.slot)}.`;
      const check = checkMove(m, to, meals);
      if (!check.ok) return check.message;
      return check.same ? `${mealTitle(m, byId)} stays on ${mealLabel(m.planned_for, m.slot)}.` : `Moved ${mealTitle(m, byId)} to ${mealLabel(to.planned_for, to.slot)}.`;
    },
    onDragCancel: ({ active }) => {
      const m = mealOf(active.data.current);
      return m ? `Cancelled. ${mealTitle(m, byId)} stays on ${mealLabel(m.planned_for, m.slot)}.` : undefined;
    },
  };

  const thisMonday = weekMondayOf(today);
  const isCurrent = weekOf === thisMonday;
  const days = weekDates(weekOf);
  const past = isCurrent && !showPast ? days.slice(0, 6).filter((d) => d < today) : [];
  const hasSnacks = meals.some((m) => m.slot === "snack");
  const slots: Slot[] = showSnacks || hasSnacks ? [...VISIBLE_SLOTS, "snack"] : VISIBLE_SLOTS;
  const sundayOpen = showSunday || days[6] === today || meals.some((m) => m.planned_for === days[6]);
  const title = isCurrent ? "This week" : weekOf === addDays(thisMonday, 7) ? "Next week" : weekOf === addDays(thisMonday, -7) ? "Last week" : "The week";
  const mealCount = new Set(meals.map((m) => `${m.planned_for}|${m.slot}`)).size;
  const opened = openMeal === null ? null : (meals.find((m) => m.id === openMeal) ?? null);

  const dayCard = (d: string) => (
    <DayCard
      key={d}
      day={d}
      isToday={d === today}
      slots={slots}
      meals={meals.filter((m) => m.planned_for === d)}
      byId={byId}
      proteinByRecipe={proteinByRecipe}
      travelOf={travelOf}
      justRolled={justRolled}
      onAdd={(slot) => setPicker({ day: d, slot })}
      onOpen={(m) => setOpenMeal(m.id)}
      onRoll={d < today ? null : (slot) => setRollSheet(slot ? { kind: "slot", day: d, slot } : { kind: "day", day: d })}
      lunch={lunch}
      trips={trips}
      onEditTrip={(trip) => setTripSheet({ trip })}
      dropCheck={(slot) => dropCheck({ planned_for: d, slot })}
    />
  );

  return (
    <main data-live={status}>
      <PageHead title={title} sub={status === "reconnecting" ? "Reconnecting" : mealCount === 0 ? "Nothing planned yet." : `${mealCount} ${mealCount === 1 ? "meal" : "meals"} planned.`}>
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center justify-between weave-bar rounded-[var(--radius-btn)]">
            <Link href={`/plan?week=${addDays(weekOf, -7)}`} className="icon-btn hover:bg-white/15" aria-label="Week before">
              <ChevronLeftIcon size={22} />
            </Link>
            <span className="truncate text-[15px] font-semibold tabular-nums">{formatWeekRange(weekOf)}</span>
            <Link href={`/plan?week=${addDays(weekOf, 7)}`} className="icon-btn hover:bg-white/15" aria-label="Week after">
              <ChevronRightIcon size={22} />
            </Link>
          </div>
          <button onClick={() => setRollSheet({ kind: "week" })} className="btn btn-yolk">
            <Die size={18} /> Roll
          </button>
          <button onClick={() => setWeekSheet(true)} className="icon-btn btn-weave" aria-label="More for this week">
            <DotsIcon size={22} />
          </button>
        </div>
      </PageHead>

      <div className="mx-auto max-w-3xl px-3 sm:px-6">
        {meals.length > 0 && (
          <>
            <Rails rails={rails} />
            <div className="mt-2 flex items-center gap-1 rounded-2xl bg-brand-tint pl-3.5 pr-0.5">
              <Link href={`/week?week=${weekOf}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-[15px] leading-tight text-body">
                <EyeIcon size={20} className="shrink-0 text-brand" />
                <span className="font-medium text-brand-deep">{ROLE_LABEL.helper} sees this, notes included</span>
              </Link>
              <button onClick={() => void share()} className="icon-btn text-brand hover:bg-card" aria-label={`Send the week to ${ROLE_LABEL.helper}`}>
                <ShareIcon size={21} />
              </button>
            </div>
          </>
        )}

        {trips.map((t) => (
          <button key={t.id} onClick={() => setTripSheet({ trip: t })} className="mt-3 flex min-h-12 w-full items-center gap-2.5 rounded-2xl bg-yolk-tint px-4 py-2 text-left text-[15px] text-ink">
            <SuitcaseIcon size={18} className="shrink-0 text-yolk-deep" />
            <span className="min-w-0 flex-1">{tripSummary(t)}</span>
            <span className="font-semibold text-brand">Edit</span>
          </button>
        ))}

        {meals.length === 0 && (
          <EmptyState mood="wink" title="A blank week.">
            Roll it from a theme, or add dishes one by one below.
            <button onClick={() => setRollSheet({ kind: "week" })} className="btn btn-primary mx-auto mt-4 flex">
              <Die size={18} /> Roll the week
            </button>
          </EmptyState>
        )}

        <DndContext
          id="plan-dnd"
          sensors={sensors}
          collisionDetection={pointerWithin}
          onDragStart={onDragStart}
          onDragOver={onDragOver}
          onDragEnd={(e) => void onDragEnd(e)}
          onDragCancel={endDrag}
          accessibility={{
            announcements,
            screenReaderInstructions: { draggable: "Press and hold a dish, then drag it to another day or mealtime." },
          }}
        >
          <div className={`space-y-4 ${past.length > 0 ? "mt-1" : "mt-4"}`}>
            {past.length > 0 && (
              <button onClick={() => setShowPast(true)} className="btn btn-ghost !mb-[-0.75rem] w-full">
                Show {past.length === 1 ? formatDayLabel(past[0]) : `${DAY_SHORT[isoDow(past[0])]} to ${DAY_SHORT[isoDow(past[past.length - 1])]}`}
              </button>
            )}
            {days.slice(past.length, 6).map(dayCard)}
            {sundayOpen ? (
              dayCard(days[6])
            ) : (
              <button onClick={() => setShowSunday(true)} className="flex min-h-14 w-full items-center justify-between rounded-[var(--radius-card)] px-4 text-left shadow-[inset_0_0_0_1.5px_var(--color-line)]">
                <span className="text-[15px] text-muted">
                  <span className="font-semibold text-ink">{formatDayLabel(days[6])}</span>, rest day
                </span>
                <span className="text-[15px] font-semibold text-brand">Plan it</span>
              </button>
            )}
          </div>

          {/* The lifted dish. Portalled so nothing on the page can clip it or sit above it. No drop
              animation: it is already in its new row by the time the finger lifts. */}
          {isClient &&
            createPortal(
              <DragOverlay dropAnimation={null} zIndex={70}>
                {dragMeal ? <DragFace meal={dragMeal} recipe={dragMeal.recipe_id ? byId[dragMeal.recipe_id] : undefined} caption={dragCaption} /> : null}
              </DragOverlay>,
              document.body,
            )}
        </DndContext>

        {!hasSnacks && (
          <button onClick={() => setShowSnacks((v) => !v)} className="btn btn-ghost mt-3">
            {showSnacks ? "Hide the snack row" : "Add a snack row"}
          </button>
        )}
      </div>

      <Toast toast={toast} onDone={() => show(null)} />

      {weekSheet && (
        <WeekSheet
          weekOf={weekOf}
          uncooked={meals.filter((m) => !m.cooked_at && m.planned_for >= today).length}
          tripsReady={tripsReady}
          onTrip={() => {
            setWeekSheet(false);
            setTripSheet({ trip: null });
          }}
          onChanged={(text) => {
            say(text);
            void refetch();
          }}
          onClose={() => setWeekSheet(false)}
        />
      )}

      {rollSheet && <RandomizeSheet scope={rollSheet} weekOf={weekOf} today={today} meals={meals} recipes={recipes} onDone={() => void refetch()} onClose={() => setRollSheet(null)} />}

      {tripSheet && (
        <TripSheet
          trip={tripSheet.trip}
          defaults={newTripDefaults(role, weekOf, today)}
          onSave={(input) => saveTrip(input, tripSheet.trip?.id)}
          onDelete={tripSheet.trip ? () => deleteTrip(tripSheet.trip!.id) : undefined}
          onClose={() => setTripSheet(null)}
        />
      )}

      {opened && (
        <MealSheet
          key={opened.id}
          meal={opened}
          title={mealTitle(opened, byId)}
          travel={travelOf(opened)}
          recipeHref={hrefFor(opened, travelOf(opened))}
          lunch={lunch}
          lunchReady={lunchReady}
          onSetLunch={(p, l) => void setLunch(opened.planned_for, p, l).then((ok) => ok || say("Where lunch is eaten did not save. Try again."))}
          onEaters={(eaters) => void patch(opened.id, { eaters }).then((ok) => ok || say("Who is eating did not save. Try again."))}
          onNote={(note) => void saveNote(opened, note)}
          onSwap={
            opened.recipe_id !== null && opened.leftover_of === null && !opened.cooked_at && opened.planned_for >= today
              ? () => {
                  setOpenMeal(null);
                  void swap(opened, asNew(opened));
                }
              : null
          }
          onRemove={() => {
            setOpenMeal(null);
            void removeWithUndo(opened);
          }}
          onClose={() => setOpenMeal(null)}
        />
      )}

      {picker && (
        <RecipePickerSheet
          day={picker.day}
          slot={picker.slot}
          recipes={recipes}
          onPlan={new Set(meals.map((m) => m.recipe_id).filter((id): id is string => id !== null))}
          pairWith={meals
            .filter((m) => m.planned_for === picker.day && m.slot === picker.slot && m.recipe_id !== null && m.leftover_of === null)
            .map((m) => byId[m.recipe_id!])
            .filter((r): r is LibraryRecipe => !!r)}
          leftoverCandidates={meals
            .filter((m): m is PlannedMeal & { recipe_id: string } => m.recipe_id !== null && m.leftover_of === null && m.planned_for <= picker.day && !(m.planned_for === picker.day && m.slot === picker.slot))
            .map((m) => ({ id: m.id, recipe_id: m.recipe_id, planned_for: m.planned_for, slot: m.slot, title: byId[m.recipe_id]?.title ?? "Recipe" }))}
          onAdd={async (dish) => (await add({ planned_for: picker.day, slot: picker.slot, ...dish })) !== null}
          onClose={() => setPicker(null)}
        />
      )}
    </main>
  );
}

/** The dietitian's three numbers, said once and quietly. */
function Rails({ rails }: { rails: ConstraintStatus[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-0.5 px-1 pt-1 text-sm" aria-label="This week against the dietitian’s plan">
      {rails.map((r) => (
        <li key={r.key} className={r.state === "violated" ? "font-medium text-yolk-deep" : r.state === "met" ? "text-leaf" : "text-muted"}>
          {r.text}
        </li>
      ))}
    </ul>
  );
}

function DayCard({
  day,
  isToday,
  slots,
  meals,
  byId,
  proteinByRecipe,
  travelOf,
  justRolled,
  onAdd,
  onOpen,
  onRoll,
  lunch,
  trips,
  onEditTrip,
  dropCheck,
}: {
  day: string;
  isToday: boolean;
  slots: Slot[];
  meals: PlannedMeal[];
  byId: Record<string, LibraryRecipe>;
  proteinByRecipe: Record<string, { j: number; l: number }>;
  travelOf: (m: PlannedMeal) => MealTravel;
  justRolled: Set<number>;
  onAdd: (slot: Slot) => void;
  onOpen: (m: PlannedMeal) => void;
  /** A mealtime, or the whole day when left out. null on a day already gone. */
  onRoll: ((slot?: Slot) => void) | null;
  lunch: LunchLocationRow[];
  trips: TripRow[];
  onEditTrip: (t: TripRow) => void;
  /** While a dish is being dragged: may it land on this day's mealtime? null when nothing is held. */
  dropCheck: (slot: Slot) => MoveCheck | null;
}) {
  const pack = packNote(lunchAway(lunch, day, travellersAt(trips, day, "lunch")));
  return (
    <section className="card overflow-hidden" aria-label={formatDayLabel(day)}>
      <div className={`flex min-h-12 items-center gap-2 pl-4 pr-1 ${isToday ? "bg-yolk" : ""}`}>
        <h2 className="font-display text-xl text-ink">{formatDayLabel(day)}</h2>
        {isToday && <span className="text-sm font-semibold text-ink">Today</span>}
        <span className={`ml-auto text-[13px] tabular-nums ${isToday ? "text-ink" : "text-muted"}`} title="From the recipes’ notes. Targets: Johnny 110 to 150 g, Lydia 70 to 80 g.">
          {dayProtein(meals, proteinByRecipe, travelOf)}
        </span>
        {onRoll && (
          <button onClick={() => onRoll()} className={`icon-btn ${isToday ? "text-ink" : "text-faint hover:text-brand"}`} aria-label={`Roll dishes for ${formatDayLabel(day)}`}>
            <Die size={19} />
          </button>
        )}
      </div>
      {travelOnDay(trips, day).map((dt) => (
        <button key={dt.person} type="button" onClick={() => onEditTrip(dt.trip)} className="flex min-h-11 w-full items-center gap-2 bg-yolk-tint px-4 text-left text-sm text-ink">
          <SuitcaseIcon size={15} className="shrink-0 text-yolk-deep" />
          {dayChipText(dt)}
        </button>
      ))}
      <div className="px-1.5 pb-1.5">
        {slots.map((slot) => {
          const ms = meals.filter((m) => m.slot === slot);
          const name = SLOT_LABEL[slot];
          return (
            <SlotRow key={slot} day={day} slot={slot} check={dropCheck(slot)}>
              <div className="w-[4.6rem] shrink-0 pt-1.5 text-sm font-medium text-muted">
                {name}
                {ms.length > 0 && (
                  <button onClick={() => onAdd(slot)} className="-mb-2 -ml-2.5 flex h-10 w-10 items-center justify-center rounded-xl text-brand hover:bg-brand-tint" aria-label={`Add another dish to ${name.toLowerCase()}, ${formatDayLabel(day)}`}>
                    <PlusIcon size={20} />
                  </button>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                {ms.map((m) => (
                  <MealChip key={m.id} meal={m} travel={travelOf(m)} recipe={m.recipe_id ? byId[m.recipe_id] : undefined} flash={justRolled.has(m.id)} onOpen={() => onOpen(m)} />
                ))}
                {ms.length === 0 && (
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => onAdd(slot)}
                      className="flex min-h-11 flex-1 items-center gap-2 rounded-xl px-3 text-[15px] font-medium text-brand shadow-[inset_0_0_0_1.5px_var(--color-line-soft)] hover:bg-brand-tint"
                      aria-label={`Add ${name.toLowerCase()} on ${formatDayLabel(day)}`}
                    >
                      <PlusIcon size={18} /> Add
                    </button>
                    {onRoll && (
                      <button onClick={() => onRoll(slot)} className="icon-btn text-faint shadow-[inset_0_0_0_1.5px_var(--color-line-soft)] hover:text-brand" aria-label={`Roll a dish for ${name.toLowerCase()} on ${formatDayLabel(day)}`}>
                        <Die size={18} />
                      </button>
                    )}
                  </div>
                )}
                {slot === "lunch" && pack && ms.length > 0 && <p className="px-1 text-sm font-medium text-yolk-deep">{pack}</p>}
              </div>
            </SlotRow>
          );
        })}
      </div>
    </section>
  );
}

/** "Protein J 120 g, L 75 g", from the recipes that carry a figure. A traveller eats none of it. */
function dayProtein(meals: PlannedMeal[], byRecipe: Record<string, { j: number; l: number }>, travelOf: (m: PlannedMeal) => MealTravel): string | null {
  let j = 0;
  let l = 0;
  for (const m of meals) {
    const p = m.recipe_id ? byRecipe[m.recipe_id] : undefined;
    if (!p) continue;
    const e = travelOf(m).eaters;
    if (e === "both" || e === "johnny") j += p.j;
    if (e === "both" || e === "lydia") l += p.l;
  }
  return j + l > 0 ? `Protein J ${j} g, L ${l} g` : null;
}

/** One mealtime row of a day, and a drop target while a dish is held over it. The highlight
 *  is paint only (tint + inset ring, no size change), so the rects dnd-kit measured when the
 *  drag began stay true. A row that refuses the dish only dims: the caption on the held
 *  dish says why, and a ring there would read as "yes". */
function SlotRow({ day, slot, check, children }: { day: string; slot: Slot; check: MoveCheck | null; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: slotDropId(day, slot), data: { planned_for: day, slot } satisfies MoveTarget });
  const lit = isOver && check !== null && !(check.ok && check.same);
  return (
    <div
      ref={setNodeRef}
      data-slot={`${day}:${slot}`}
      data-drop={lit ? (check.ok ? "ok" : "refused") : undefined}
      className={`flex gap-1 border-t px-2.5 py-2 transition-[background-color,box-shadow] duration-150 ${
        !lit ? "border-line-soft" : check.ok ? "rounded-xl border-transparent bg-brand-tint ring-2 ring-inset ring-brand" : "rounded-xl border-transparent bg-ink/5"
      }`}
    >
      {children}
    </div>
  );
}

/** A meal's picture: the plate, or a note mark for a one-off line. */
function MealThumb({ meal, recipe }: { meal: PlannedMeal; recipe: LibraryRecipe | undefined }) {
  if (meal.recipe_id === null)
    return (
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-well text-muted">
        <NoteIcon size={20} />
      </span>
    );
  return <Plate src={recipe?.image_url} status={recipe?.status} px={44} className="w-11 shrink-0" />;
}

/** What is unusual about this meal, in a few words. The ordinary case says nothing. */
function mealFacts(meal: PlannedMeal, travel: MealTravel, recipe: LibraryRecipe | undefined): string | null {
  const bits: string[] = [];
  if (meal.leftover_of !== null) bits.push("Leftovers");
  else if (recipe?.status === "new") bits.push("Never tried");
  if (travel.eaters === null) bits.push("Nobody home");
  else if (travel.eaters !== "both") bits.push(EATERS_LABEL[travel.eaters]);
  return bits.length ? bits.join(", ") : null;
}

/** The dish as it looks in the hand: lifted off the page, tilted a touch, with a line
 *  above it saying where it would land (or why it can't). */
function DragFace({ meal, recipe, caption }: { meal: PlannedMeal; recipe: LibraryRecipe | undefined; caption: { ok: boolean; text: string } | null }) {
  return (
    <div className="relative h-full w-full cursor-grabbing">
      {caption && (
        <span
          aria-hidden
          // no wider than the held dish, which is already on screen: a long reason wraps
          className={`absolute bottom-full left-1 mb-2 w-max max-w-full text-balance rounded-xl px-3 py-1.5 text-sm font-semibold leading-snug shadow-md ${caption.ok ? "bg-ink text-white" : "bg-card text-chilli"}`}
        >
          {caption.text}
        </span>
      )}
      <div className="animate-lift flex h-full w-full -rotate-1 scale-[1.02] items-center gap-2.5 rounded-2xl bg-card py-1.5 pl-1.5 pr-2 shadow-[0_18px_34px_-14px_rgb(42_36_18/0.6)] ring-2 ring-yolk">
        <MealThumb meal={meal} recipe={recipe} />
        <span className="line-clamp-2 min-w-0 flex-1 text-[15px] font-semibold leading-tight text-ink">{meal.recipe_id === null ? meal.custom_text : (recipe?.title ?? "Recipe")}</span>
      </div>
    </div>
  );
}

function MealChip({ meal, travel, recipe, flash, onOpen }: { meal: PlannedMeal; travel: MealTravel; recipe: LibraryRecipe | undefined; flash: boolean; onOpen: () => void }) {
  // A saved meal only: a pending one has no row to move yet.
  const pending = meal.id < 0;
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: mealDragId(meal.id), data: { mealId: meal.id }, disabled: pending });
  const href = hrefFor(meal, travel);
  const title = meal.recipe_id === null ? (meal.custom_text ?? "One-off") : (recipe?.title ?? "Recipe");
  const facts = mealFacts(meal, travel, recipe);
  const words = (
    <>
      <span className={`line-clamp-3 text-[15px] leading-tight ${meal.recipe_id === null ? "text-body" : "font-semibold text-ink"}`}>{title}</span>
      {facts && <span className="mt-0.5 block text-[13px] leading-tight text-muted">{facts}</span>}
    </>
  );
  return (
    <div>
      <div
        ref={setNodeRef}
        {...listeners}
        data-meal={meal.id}
        onClickCapture={swallowClickAfterDrop}
        // no text selection or iOS link callout on the press-and-hold that picks it up
        className={`flex w-full items-center gap-2.5 rounded-2xl ${pending ? "opacity-60" : "cursor-grab touch-manipulation select-none [-webkit-touch-callout:none]"} ${isDragging ? "opacity-30" : ""} ${flash ? "animate-rolled-in" : ""}`}
      >
        <MealThumb meal={meal} recipe={recipe} />
        {href ? (
          <Link href={href} draggable={false} className="min-w-0 flex-1 py-1.5">
            {words}
          </Link>
        ) : (
          <button onClick={onOpen} disabled={pending} className="min-w-0 flex-1 py-1.5 text-left">
            {words}
          </button>
        )}
        <button onClick={onOpen} disabled={pending} className="icon-btn -mr-1 !w-10 text-faint hover:bg-page hover:text-ink" aria-label={`Note, who eats and more for ${title}`}>
          <DotsIcon size={20} />
        </button>
      </div>
      {meal.note && (
        <button onClick={onOpen} className="mb-1 mt-0.5 block w-full" aria-label={`Edit the note for ${title}: ${meal.note}`}>
          <CookNote text={meal.note} reader="planner" />
        </button>
      )}
    </div>
  );
}
