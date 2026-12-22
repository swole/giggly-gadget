// Two quick taps on the same star are two saves. Sent together they can land in either
// order, so each thing being saved gets one lane: one save out at a time, and only the
// newest of whatever was tapped meanwhile goes next. Pure and tested.

type Lane = { next: { value: unknown } | null; done: Promise<string | null> };
const lanes = new Map<string, Lane>();

/**
 * `post` answers null when it saved, or the reason it did not. `settle` hears the outcome:
 * the value now stored, which is the last one that saved, or `before` when none did.
 * Every caller in the lane gets the final answer.
 */
export function saveLatest<T>(key: string, value: T, before: T, post: (v: T) => Promise<string | null>, settle: (stored: T) => void): Promise<string | null> {
  const open = lanes.get(key);
  if (open) {
    open.next = { value };
    return open.done;
  }
  const lane: Lane = { next: { value }, done: Promise.resolve(null) };
  lanes.set(key, lane);
  lane.done = (async () => {
    let stored = before;
    let err: string | null = null;
    while (lane.next) {
      const v = lane.next.value as T;
      lane.next = null;
      err = await post(v);
      if (!err) stored = v;
    }
    lanes.delete(key);
    settle(stored);
    return err;
  })();
  return lane.done;
}
