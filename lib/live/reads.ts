// A list on screen changes in two ways: a read brings all of it, and an edit changes one row.
// A read already on its way when an edit is made answers with the world before it, and would
// put the old row back: the tick disappears, the removed item returns. So an answer that an
// edit has overtaken is thrown away and asked for again. Pure and tested.

export function liveReads<T>() {
  let edits = 0; // made or heard of on this phone
  let saving = 0;
  let missed: (() => void) | null = null;
  let started = 0;
  let shown = 0;

  /** `read` answers null when it could not get everything; what is on screen then stays. */
  async function refresh(read: () => Promise<T | null>, apply: (v: T) => void): Promise<void> {
    const mine = ++started;
    for (let tries = 0; tries < 6; tries++) {
      // The first repeat goes at once. After that, a burst (a list being rebuilt row by row) gets time to end.
      if (tries > 1) await new Promise((r) => setTimeout(r, 300 * tries));
      const at = edits;
      const v = await read();
      if (v === null || mine < shown) return; // no answer, or a later read is already on screen
      if (saving > 0) {
        missed = () => void refresh(read, apply);
        return;
      }
      if (at === edits) {
        shown = mine;
        return apply(v);
      }
    }
  }

  /** Wrap a save that has already been shown on screen. Reads wait for it. */
  async function edit<R>(save: () => Promise<R>): Promise<R> {
    edits++;
    saving++;
    try {
      return await save();
    } finally {
      edits++;
      saving--;
      if (saving === 0 && missed) {
        const again = missed;
        missed = null;
        again();
      }
    }
  }

  /** A row changed here by another road: Realtime, or a save that keeps its own books. */
  const heard = () => void edits++;

  return { refresh, edit, heard };
}
