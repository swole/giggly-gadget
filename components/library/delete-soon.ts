// A recipe deleted from its own page waits a few seconds before anything is sent, so Undo
// only has to call it off: no meal, tick or photo ever has to be put back together. It is
// sent early when another delete starts or the app is left, and the reason is shown if the
// server says no.
import type { ToastMessage } from "@/components/ui/Toast";
import { hideRecipe, removeRecipe, showRecipe } from "./facts";

/** `ahead`: how many coming meals the sheet said would go. The server refuses if there are more by now. */
export type Doomed = { id: string; title: string; ahead: number };

export const UNDO_MS = 7000;
const READ_MS = 10000;

let waiting: { dish: Doomed; timer: ReturnType<typeof setTimeout> } | null = null;
let note: ToastMessage | null = null;
let clearing: ReturnType<typeof setTimeout> | undefined;
let refused: () => void = () => {};
const listeners = new Set<() => void>();

function say(next: ToastMessage | null, ms?: number) {
  clearTimeout(clearing);
  note = next;
  if (next && ms) clearing = setTimeout(() => say(null), ms);
  listeners.forEach((l) => l());
}

export function deleteSoon(dish: Doomed) {
  if (waiting?.dish.id === dish.id) clearTimeout(waiting.timer);
  else sendWaiting();
  hideRecipe(dish.id);
  waiting = { dish, timer: setTimeout(sendWaiting, UNDO_MS) };
  say({ text: `${dish.title} is deleted.`, actions: [{ label: "Undo", run: callOff }] });
}

function callOff() {
  if (!waiting) return;
  clearTimeout(waiting.timer);
  showRecipe(waiting.dish.id);
  waiting = null;
  say(null);
}

export function sendWaiting() {
  if (!waiting) return;
  const { dish, timer } = waiting;
  clearTimeout(timer);
  waiting = null;
  say(null);
  void removeRecipe(dish.id, { ahead: dish.ahead }).then((err) => {
    if (!err) return;
    say({ text: `${dish.title} was not deleted. ${err}` }, READ_MS);
    refused();
  });
}

export const dismiss = () => say(null);
export const readNote = (): ToastMessage | null => note;
export function watchNote(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}
/** What to do when the server says no: the page that offered the delete was out of date. */
export function whenRefused(run: () => void) {
  refused = run;
}
