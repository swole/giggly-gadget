import { liveReads } from "./reads";

/** A server whose answers can be held back. */
function server(rows: string) {
  const waiting: (() => void)[] = [];
  const s = {
    rows,
    asked: 0,
    read: () => {
      s.asked++;
      const seen = s.rows;
      return new Promise<string | null>((r) => waiting.push(() => r(seen)));
    },
    answer: async () => {
      waiting.shift()?.();
      await new Promise((r) => setTimeout(r, 0));
    },
  };
  return s;
}

describe("liveReads", () => {
  test("a tick made while the list is being read is not undone by the older answer", async () => {
    const s = server("egg");
    let screen = "egg";
    const live = liveReads<string>();
    void live.refresh(s.read, (v) => (screen = v));
    screen = "egg ticked";
    await live.edit(async () => {
      s.rows = "egg ticked";
    });
    await s.answer(); // the answer from before the tick
    expect(screen).toBe("egg ticked");
    expect(s.asked).toBe(2);
    await s.answer();
    expect(screen).toBe("egg ticked");
  });

  test("an answer that lands mid-save waits, then the list is read again", async () => {
    const s = server("egg");
    let screen = "egg";
    const live = liveReads<string>();
    let saved = () => {};
    const save = live.edit(() => new Promise<void>((r) => (saved = r)));
    screen = "egg ticked";
    void live.refresh(s.read, (v) => (screen = v));
    await s.answer();
    expect(screen).toBe("egg ticked");
    s.rows = "egg ticked, milk";
    saved();
    await save;
    await s.answer();
    expect(screen).toBe("egg ticked, milk");
  });

  test("a change heard over Realtime counts too", async () => {
    const s = server("egg");
    let screen = "egg";
    const live = liveReads<string>();
    void live.refresh(s.read, (v) => (screen = v));
    live.heard();
    screen = "egg, milk";
    s.rows = "egg, milk";
    await s.answer();
    expect(screen).toBe("egg, milk");
  });

  test("a burst of changes is waited out", async () => {
    jest.useFakeTimers();
    let screen = "old";
    let asked = 0;
    const live = liveReads<string>();
    const done = live.refresh(async () => {
      if (++asked < 4) live.heard(); // a rebuild is still adding rows
      return `read ${asked}`;
    }, (v) => (screen = v));
    await jest.advanceTimersByTimeAsync(5000);
    await done;
    expect(screen).toBe("read 4");
    jest.useRealTimers();
  });

  test("a failed read keeps the screen, and a slow one never covers a newer one", async () => {
    const live = liveReads<string>();
    let screen = "old";
    await live.refresh(async () => null, (v) => (screen = v));
    expect(screen).toBe("old");
    const slow = server("first");
    void live.refresh(slow.read, (v) => (screen = v));
    await live.refresh(async () => "second", (v) => (screen = v));
    await slow.answer();
    expect(screen).toBe("second");
  });
});
