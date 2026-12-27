/**
 * A small in-memory Firestore for the billing tests. It keeps what is written (dates
 * become timestamps, as in the real one), and every where() / limit() gives a NEW query,
 * like the real one: the original is untouched.
 */
type Data = Record<string, unknown>

export function createMemoryDb() {
  const store = new Map<string, Data>()
  let counter = 0
  let txQueue: Promise<void> = Promise.resolve()

  const stored = (d: Data): Data =>
    Object.fromEntries(
      Object.entries(d).map(([k, v]) => [k, v instanceof Date ? { toDate: () => v } : v])
    )
  const time = (v: unknown) =>
    ((v as { toDate?: () => Date })?.toDate?.() ?? (v as Date))?.getTime?.() ?? v

  function docRef(path: string) {
    return {
      id: path.split('/').pop()!,
      path,
      collection: (sub: string) => query(`${path}/${sub}`),
      get: async () => ({
        exists: store.has(path),
        id: path.split('/').pop(),
        data: () => store.get(path),
      }),
      set: async (d: Data, opts?: { merge?: boolean }) =>
        void store.set(
          path,
          opts?.merge ? { ...(store.get(path) ?? {}), ...stored(d) } : stored(d)
        ),
      update: async (d: Data) => {
        if (!store.has(path)) throw new Error(`NOT_FOUND ${path}`)
        store.set(path, { ...store.get(path)!, ...stored(d) })
      },
    }
  }

  function query(
    path: string,
    filters: Array<[string, string, unknown]> = [],
    order: string | null = null,
    max = Infinity,
    fields: string[] | null = null,
    desc = false
  ): unknown {
    return {
      where: (f: string, op: string, v: unknown) =>
        query(path, [...filters, [f, op, v]], order, max, fields, desc),
      orderBy: (f: string, dir?: string) => query(path, filters, f, max, fields, dir === 'desc'),
      limit: (n: number) => query(path, filters, order, n, fields, desc),
      select: (...only: string[]) => query(path, filters, order, max, only, desc),
      get: async () => {
        const prefix = `${path}/`
        let rows = [...store.entries()]
          .filter(([p]) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
          .filter(([, d]) =>
            filters.every(([f, op, v]) => {
              const a = time(d[f])
              const b = time(v)
              if (a === undefined || a === null) return false
              if (op === '>=') return (a as number) >= (b as number)
              if (op === '<=') return (a as number) <= (b as number)
              return a === b
            })
          )
        if (order)
          rows = rows.sort(
            (a, b) => (Number(time(a[1][order!])) - Number(time(b[1][order!]))) * (desc ? -1 : 1)
          )
        const docs = rows.slice(0, max).map(([p, d]) => ({
          id: p.slice(prefix.length),
          data: () =>
            fields ? Object.fromEntries(fields.filter((f) => f in d).map((f) => [f, d[f]])) : d,
          ref: docRef(p),
        }))
        return { docs, size: docs.length, empty: docs.length === 0 }
      },
      add: async (d: Data) => {
        const id = `auto${String(++counter).padStart(4, '0')}`
        store.set(`${path}/${id}`, stored(d))
        return docRef(`${path}/${id}`)
      },
      doc: (id?: string) => docRef(`${path}/${id ?? `auto${String(++counter).padStart(4, '0')}`}`),
    }
  }

  const db = {
    doc: docRef,
    collection: (path: string) => query(path),
    // Transactions run one after another, as Firestore's retry on contention ends up doing.
    runTransaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      const run = txQueue.then(() =>
        fn({
          get: (ref: ReturnType<typeof docRef>) => ref.get(),
          update: (ref: ReturnType<typeof docRef>, d: Data) => ref.update(d),
          set: (ref: ReturnType<typeof docRef>, d: Data) => ref.set(d),
        })
      )
      txQueue = run.then(
        () => undefined,
        () => undefined
      )
      return run
    },
    batch: () => {
      const ops: Array<() => Promise<void>> = []
      const api = {
        set: (ref: ReturnType<typeof docRef>, d: Data) => (ops.push(() => ref.set(d)), api),
        update: (ref: ReturnType<typeof docRef>, d: Data) => (ops.push(() => ref.update(d)), api),
        commit: async () => {
          for (const op of ops) await op()
        },
      }
      return api
    },
  } as never

  return { db, store, ts: (iso: string) => ({ toDate: () => new Date(iso) }) }
}
