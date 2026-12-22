import { factFor } from "@/lib/library/facts";
import { deleteSoon, readNote, sendWaiting, UNDO_MS, whenRefused } from "./delete-soon";
import { readFacts } from "./facts";

const sent = jest.fn();
let answer: () => Promise<unknown>;
const ok = async () => ({ ok: true, json: async () => ({ ok: true }) });
const no = (error: string) => async () => ({ ok: false, json: async () => ({ error }) });
const lost = async () => {
  throw new TypeError("Failed to fetch");
};
const hidden = (id: string, fetchedAt = Date.now() + 60_000) => factFor(readFacts(), id, fetchedAt)?.removed;
const undo = () => readNote()?.actions?.[0]?.run();

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-23T04:00:00Z") });
  sent.mockClear();
  answer = ok;
  whenRefused(() => {});
  global.fetch = ((url: string, init: RequestInit) => (sent(init.method, url, init.keepalive), answer())) as typeof fetch;
});
afterEach(async () => {
  sendWaiting();
  await jest.runAllTimersAsync();
  jest.useRealTimers();
});

test("nothing is sent while Undo is up, and the dish is hidden even from a page fetched meanwhile", async () => {
  deleteSoon({ id: "a", title: "Laksa", ahead: 2 });
  expect(readNote()?.text).toBe("Laksa is deleted.");
  await jest.advanceTimersByTimeAsync(UNDO_MS - 1);
  expect(sent).not.toHaveBeenCalled();
  expect(hidden("a")).toBe(true);
  await jest.advanceTimersByTimeAsync(1);
  expect(sent.mock.calls).toEqual([["DELETE", "/api/recipes/a?ahead=2", true]]);
  expect(readNote()).toBeNull();
  expect(hidden("a", Date.now() - 1)).toBe(true);
  expect(hidden("a")).toBeUndefined(); // answered, so a newer page speaks for itself again
});

test("Undo calls it off: nothing is ever sent", async () => {
  deleteSoon({ id: "b", title: "Laksa", ahead: 0 });
  undo();
  expect(hidden("b", Date.now() - 1)).toBe(false);
  expect(readNote()).toBeNull();
  await jest.advanceTimersByTimeAsync(UNDO_MS * 2);
  expect(sent).not.toHaveBeenCalled();
});

test("a second delete sends the first at once, and Undo is then about the second", async () => {
  deleteSoon({ id: "c", title: "Laksa", ahead: 0 });
  deleteSoon({ id: "d", title: "Satay", ahead: 0 });
  expect(sent.mock.calls.map((c) => c[1])).toEqual(["/api/recipes/c?ahead=0"]);
  undo();
  await jest.advanceTimersByTimeAsync(UNDO_MS);
  expect(sent).toHaveBeenCalledTimes(1);
  expect(hidden("d", Date.now() - UNDO_MS - 1)).toBe(false);
});

test("the same dish twice waits once", async () => {
  deleteSoon({ id: "e", title: "Laksa", ahead: 0 });
  await jest.advanceTimersByTimeAsync(5000);
  deleteSoon({ id: "e", title: "Laksa", ahead: 0 });
  await jest.advanceTimersByTimeAsync(5000);
  expect(sent).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(UNDO_MS);
  expect(sent).toHaveBeenCalledTimes(1);
});

test("a refusal brings the dish back, says why, and has the page asked for again", async () => {
  const again = jest.fn();
  whenRefused(again);
  answer = no("It is on the plan tomorrow now. Open it again to delete it.");
  deleteSoon({ id: "f", title: "Laksa", ahead: 0 });
  await jest.advanceTimersByTimeAsync(UNDO_MS);
  expect(readNote()?.text).toBe("Laksa was not deleted. It is on the plan tomorrow now. Open it again to delete it.");
  expect(hidden("f", Date.now() - 1)).toBe(false);
  expect(again).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(10_000);
  expect(readNote()).toBeNull();
});

test("a lost answer is asked again before anyone is told anything", async () => {
  let first = true;
  answer = () => (first ? ((first = false), lost()) : ok());
  deleteSoon({ id: "g", title: "Laksa", ahead: 0 });
  await jest.advanceTimersByTimeAsync(UNDO_MS + 2000);
  expect(sent).toHaveBeenCalledTimes(2);
  expect(readNote()).toBeNull();
  answer = lost;
  deleteSoon({ id: "h", title: "Satay", ahead: 0 });
  await jest.advanceTimersByTimeAsync(UNDO_MS + 2000);
  expect(readNote()?.text).toBe("Satay was not deleted. No connection. Try again.");
});
