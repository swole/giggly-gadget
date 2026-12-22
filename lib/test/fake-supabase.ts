// A few tables in memory with the slice of the Supabase client the routes use, so a test can
// say what is in the database, call a route, and look at what is left.

type Row = Record<string, unknown>;

export function fakeSupabase(tables: Record<string, Row[]>, failing: Partial<Record<string, "select" | "insert" | "update" | "delete">> = {}) {
  let nextId = 1000;
  return {
    from(table: string) {
      const rows = (tables[table] ??= []);
      const tests: ((r: Row) => boolean)[] = [];
      let action: { kind: "select" } | { kind: "insert"; rows: Row[] } | { kind: "update"; patch: Row } | { kind: "delete" } = { kind: "select" };
      let sort: { by: string; up: boolean } | null = null;
      let most = Infinity;
      const run = (): { data: Row[] | null; error: { message: string } | null; count: number } => {
        if (failing[table] === action.kind) return { data: null, error: { message: `${table} ${action.kind} failed` }, count: 0 };
        if (action.kind === "insert") {
          const added = action.rows.map((r) => ({ id: nextId++, ...r }));
          rows.push(...added);
          return { data: added, error: null, count: added.length };
        }
        let hit = rows.filter((r) => tests.every((t) => t(r)));
        if (action.kind === "update") for (const r of hit) Object.assign(r, action.patch);
        if (action.kind === "delete") tables[table].splice(0, rows.length, ...rows.filter((r) => !hit.includes(r)));
        if (sort) {
          const { by, up } = sort;
          hit = [...hit].sort((a, b) => (String(a[by]) < String(b[by]) ? -1 : 1) * (up ? 1 : -1));
        }
        return { data: hit.slice(0, most).map((r) => ({ ...r })), error: null, count: hit.length };
      };
      const one = () => {
        const r = run();
        return { data: r.data?.[0] ?? null, error: r.error };
      };
      const q = {
        select: () => q,
        insert: (r: Row | Row[]) => ((action = { kind: "insert", rows: Array.isArray(r) ? r : [r] }), q),
        /** Only as { onConflict: "id", ignoreDuplicates: true }: rows already there are left alone. */
        upsert: (r: Row[]) => ((action = { kind: "insert", rows: r.filter((x) => !rows.some((y) => y.id === x.id)) }), q),
        update: (patch: Row) => ((action = { kind: "update", patch }), q),
        delete: () => ((action = { kind: "delete" }), q),
        eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q),
        is: (k: string, v: null) => (tests.push((r) => (r[k] ?? null) === v), q),
        gte: (k: string, v: string) => (tests.push((r) => String(r[k]) >= v), q),
        lte: (k: string, v: string) => (tests.push((r) => String(r[k]) <= v), q),
        in: (k: string, vs: unknown[]) => (tests.push((r) => vs.includes(r[k])), q),
        order: (by: string, o?: { ascending?: boolean }) => ((sort = { by, up: o?.ascending !== false }), q),
        limit: (n: number) => ((most = n), q),
        maybeSingle: async () => one(),
        single: async () => one(),
        then: (ok: (v: ReturnType<typeof run>) => unknown, no?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, no),
      };
      return q;
    },
  };
}
