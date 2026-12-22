import { saveLatest } from "./save-latest";

const later = <T,>(v: T, ms: number) => new Promise<T>((r) => setTimeout(() => r(v), ms));

describe("saveLatest", () => {
  test("a second value waits for the first, and wins", async () => {
    const sent: number[] = [];
    let out = 0;
    let most = 0;
    const post = async (v: number) => {
      most = Math.max(most, ++out);
      sent.push(v);
      await later(null, v === 4 ? 30 : 1);
      out--;
      return null;
    };
    const stored: number[] = [];
    const a = saveLatest("r1", 4, 0, post, (v) => stored.push(v));
    const b = saveLatest("r1", 3.5, 4, post, (v) => stored.push(v));
    expect(await Promise.all([a, b])).toEqual([null, null]);
    expect(sent).toEqual([4, 3.5]);
    expect(most).toBe(1);
    expect(stored).toEqual([3.5]);
  });

  test("taps in between are skipped", async () => {
    const sent: number[] = [];
    const post = async (v: number) => {
      sent.push(v);
      return later(null, 5);
    };
    void saveLatest("r2", 1, 0, post, () => {});
    void saveLatest("r2", 2, 1, post, () => {});
    await saveLatest("r2", 3, 2, post, () => {});
    expect(sent).toEqual([1, 3]);
  });

  test("a failed save goes back to the last one that held", async () => {
    let stored = -1;
    const post = async (v: number) => later(v === 3.5 ? "No connection" : null, 5);
    void saveLatest("r3", 4, 2, post, (v) => (stored = v));
    expect(await saveLatest("r3", 3.5, 4, post, (v) => (stored = v))).toBe("No connection");
    expect(stored).toBe(4);
  });

  test("an early failure does not undo a later success", async () => {
    let stored = -1;
    const post = async (v: number) => later(v === 4 ? "No connection" : null, 5);
    void saveLatest("r4", 4, 2, post, (v) => (stored = v));
    expect(await saveLatest("r4", 3, 4, post, (v) => (stored = v))).toBeNull();
    expect(stored).toBe(3);
  });
});
