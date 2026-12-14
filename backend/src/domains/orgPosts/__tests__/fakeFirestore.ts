/**
 * Small in-memory Firestore for route tests: documents by path, collections
 * with where(== and >=) / orderBy / startAfter / limit, add, update, delete.
 */
type Data = Record<string, unknown>

export class FakeDb {
  docs = new Map<string, Data>()
  private counter = 0

  /** Atomic set/update/delete, like Firestore's WriteBatch. */
  batch = () => {
    const ops: Array<() => Promise<void>> = []
    const api = {
      set: (ref: { set: (d: Data) => Promise<void> }, data: Data) => {
        ops.push(() => ref.set(data))
        return api
      },
      update: (ref: { update: (d: Data) => Promise<void> }, data: Data) => {
        ops.push(() => ref.update(data))
        return api
      },
      delete: (ref: { delete: () => Promise<void> }) => {
        ops.push(() => ref.delete())
        return api
      },
      commit: async () => {
        for (const op of ops) await op()
      },
    }
    return api
  }

  /** Runs the function with a transaction whose reads/writes apply at once. */
  runTransaction = async <T>(
    fn: (tx: {
      get: (ref: { get: () => Promise<unknown> }) => Promise<unknown>
      set: (ref: { set: (d: Data) => Promise<void> }, d: Data) => Promise<void>
      update: (ref: { update: (d: Data) => Promise<void> }, d: Data) => Promise<void>
      delete: (ref: { delete: () => Promise<void> }) => Promise<void>
    }) => Promise<T>
  ): Promise<T> =>
    fn({
      get: (ref) => ref.get(),
      set: (ref, d) => ref.set(d),
      update: (ref, d) => ref.update(d),
      delete: (ref) => ref.delete(),
    })

  /** Many documents at once, in the order asked, like Firestore's getAll. */
  getAll = async <T>(...refs: Array<{ get: () => Promise<T> }>): Promise<T[]> =>
    Promise.all(refs.map((ref) => ref.get()))

  seed(path: string, data: Data): void {
    this.docs.set(path, structuredCloneKeepDates(data))
  }

  doc = (path: string) => {
    return {
      id: path.split('/').pop() as string,
      path,
      get: async () => {
        const data = this.docs.get(path)
        return { exists: data !== undefined, id: path.split('/').pop(), data: () => data }
      },
      set: async (data: Data) => void this.docs.set(path, structuredCloneKeepDates(data)),
      update: async (patch: Data) => {
        const current = this.docs.get(path)
        if (!current) throw new Error(`No document to update: ${path}`)
        this.docs.set(path, { ...current, ...structuredCloneKeepDates(patch) })
      },
      delete: async () => void this.docs.delete(path),
      collection: (name: string) => this.collection(`${path}/${name}`),
    }
  }

  collection = (path: string) => {
    const filters: Array<[string, string, unknown]> = []
    const asTime = (v: unknown) => (v instanceof Date ? v.getTime() : v)
    const matches = (value: unknown, op: string, wanted: unknown) => {
      // as in Firestore, a range never matches a missing or null field
      if (op === '>=') {
        if (value === null || value === undefined) return false
        return (asTime(value) as number) >= (asTime(wanted) as number)
      }
      return value === wanted
    }
    let order: { field: string; dir: 'asc' | 'desc' } | null = null
    let after: Date | null = null
    let max = Infinity

    const run = () => {
      const prefix = `${path}/`
      let rows = [...this.docs.entries()]
        .filter(([p]) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
        .map(([p, data]) => ({ id: p.slice(prefix.length), data }))
        .filter((r) => filters.every(([f, op, v]) => matches(r.data[f], op, v)))
      if (order) {
        const { field, dir } = order
        rows.sort((a, b) => {
          const av = (a.data[field] as Date).getTime()
          const bv = (b.data[field] as Date).getTime()
          return dir === 'desc' ? bv - av : av - bv
        })
        if (after) {
          const t = after.getTime()
          rows = rows.filter((r) => {
            const v = (r.data[order!.field] as Date).getTime()
            return order!.dir === 'desc' ? v < t : v > t
          })
        }
      }
      return rows.slice(0, max).map((r) => ({
        id: r.id,
        exists: true,
        data: () => r.data,
        ref: this.doc(`${path}/${r.id}`),
      }))
    }

    const query = {
      where(field: string, op: string, value: unknown) {
        filters.push([field, op, value])
        return query
      },
      orderBy(field: string, dir: 'asc' | 'desc' = 'asc') {
        order = { field, dir }
        return query
      },
      startAfter(value: Date) {
        after = value
        return query
      },
      limit(n: number) {
        max = n
        return query
      },
      get: async () => {
        const docs = run()
        return { docs, size: docs.length, empty: docs.length === 0 }
      },
      add: async (data: Data) => {
        const id = `auto${++this.counter}`
        this.docs.set(`${path}/${id}`, structuredCloneKeepDates(data))
        return this.doc(`${path}/${id}`)
      },
      doc: (id?: string) => this.doc(`${path}/${id ?? `auto${++this.counter}`}`),
    }
    return query
  }
}

function structuredCloneKeepDates(data: Data): Data {
  const out: Data = {}
  for (const [k, v] of Object.entries(data)) {
    out[k] =
      v instanceof Date
        ? new Date(v.getTime())
        : v && typeof v === 'object' && !Array.isArray(v)
          ? structuredCloneKeepDates(v as Data)
          : v
  }
  return out
}
