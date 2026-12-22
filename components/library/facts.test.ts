import { factFor } from "@/lib/library/facts";
import { deleteRecipe, readFacts, removeUntried } from "./facts";

const sent = jest.fn();
let answers: (() => unknown)[] = [];
const ok = () => ({ ok: true, json: async () => ({ ok: true }) });
const no = (body: unknown) => () => ({ ok: false, json: async () => body });
const lost = () => {
  throw new TypeError("Failed to fetch");
};
const removed = (id: string, fetchedAt: number) => factFor(readFacts(), id, fetchedAt)?.removed;

beforeEach(() => {
  jest.useFakeTimers({ now: new Date("2026-12-23T04:00:00Z") });
  sent.mockClear();
  answers = [ok];
  global.fetch = (async (url: string, init: RequestInit) => (sent(init.method, url), (answers.length > 1 ? answers.shift()! : answers[0])())) as unknown as typeof fetch;
});
afterEach(() => jest.useRealTimers());

test("a dish stays everywhere until the server has deleted it", async () => {
  const before = Date.now() - 1;
  const going = deleteRecipe("a", 2);
  expect(removed("a", before)).toBeUndefined();
  expect(await going).toEqual({ error: null });
  expect(sent.mock.calls).toEqual([["DELETE", "/api/recipes/a?ahead=2"]]);
  expect(removed("a", before)).toBe(true);
});

test("a refusal keeps the dish and says what is planned now", async () => {
  answers = [no({ error: "It has been planned since.", ahead: 3, next: "2026-12-24" })];
  expect(await deleteRecipe("b", 0)).toEqual({ error: "It has been planned since.", coming: { ahead: 3, next: "2026-12-24" } });
  expect(removed("b", 0)).toBeUndefined();
});

test("a lost answer is asked for once more", async () => {
  answers = [lost, ok];
  const going = deleteRecipe("c", 0);
  await jest.advanceTimersByTimeAsync(1500);
  expect(await going).toEqual({ error: null });
  expect(sent).toHaveBeenCalledTimes(2);
});

test("with no signal at all the dish stays, and the reason comes back", async () => {
  answers = [lost];
  const going = deleteRecipe("d", 0);
  await jest.advanceTimersByTimeAsync(1500);
  expect(await going).toEqual({ error: "No connection. Try again." });
  expect(sent).toHaveBeenCalledTimes(2);
  expect(removed("d", 0)).toBeUndefined();
});

test("the sorting deck hides a dish at once, even from a page fetched meanwhile, and brings it back if refused", async () => {
  answers = [no({ error: "It has been planned since." })];
  const going = removeUntried("e");
  expect(removed("e", Date.now() + 60_000)).toBe(true);
  expect(await going).toBe("It has been planned since.");
  expect(sent.mock.calls).toEqual([["DELETE", "/api/recipes/e?untried=1"]]);
  expect(removed("e", Date.now() - 1)).toBe(false);
});
