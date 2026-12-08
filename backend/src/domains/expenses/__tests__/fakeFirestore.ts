/**
 * A small in-memory Firestore for the expense tests: documents, range and equality queries,
 * auto ids, and the one kind of transaction the code uses.
 */
type Data = Record<string, unknown>

export const store = new Map<string, Data>()
let autoId = 0
export const files = new Map<string, { data: Buffer; contentType?: string }>()

export const resetStore = () => {
  store.clear()
  files.clear()
  autoId = 0
}

// Firestore stores times as timestamps; a stored time and a Date compare as moments.
const asTime = (v: unknown) =>
  v instanceof Date
    ? v.getTime()
    : typeof (v as { toDate?: () => Date })?.toDate === 'function'
      ? (v as { toDate: () => Date }).toDate().getTime()
      : v

const compare = (a: unknown, op: string, b: unknown) => {
  const x = asTime(a)
  const y = asTime(b)
  if (op === 'in') return Array.isArray(b) && b.includes(a)
  if (x === undefined || x === null) return false
  if (op === '>=') return (x as string | number) >= (y as string | number)
  if (op === '<=') return (x as string | number) <= (y as string | number)
  return x === y
}

/** Firestore keeps a Date as a timestamp: reading it back gives something with toDate(). */
const isServerTime = (v: unknown) =>
  typeof v === 'object' && v !== null && /ServerTimestamp/.test(v.constructor?.name ?? '')

const stamped = (data: Data): Data =>
  Object.fromEntries(
    Object.entries(data).map(([k, v]) => {
      if (v instanceof Date) return [k, { toDate: () => v }]
      // FieldValue.serverTimestamp(): Firestore puts the time of the write there
      if (isServerTime(v)) {
        const now = new Date()
        return [k, { toDate: () => now }]
      }
      return [k, v]
    })
  )

const transformOf = (v: unknown) =>
  typeof v === 'object' && v !== null ? (v.constructor?.name ?? '') : ''

/** FieldValue.arrayUnion / arrayRemove / delete, applied the way Firestore applies them. */
function applyTransforms(before: Data, data: Data): Data {
  const out: Data = { ...data }
  for (const [k, v] of Object.entries(data)) {
    const kind = transformOf(v)
    const elements = (v as { elements?: unknown[] })?.elements ?? []
    const current = Array.isArray(before[k]) ? (before[k] as unknown[]) : []
    if (kind === 'ArrayUnionTransform') {
      out[k] = [...current, ...elements.filter((e) => !current.includes(e))]
    } else if (kind === 'ArrayRemoveTransform') {
      out[k] = current.filter((e) => !elements.includes(e))
    } else if (kind === 'DeleteTransform') {
      delete out[k]
    }
  }
  return out
}

/** The document after a merge: deleted fields go, the rest is laid over what was there. */
function merged(before: Data, data: Data): Data {
  const next = { ...before, ...applyTransforms(before, stamped(data)) }
  for (const [k, v] of Object.entries(data)) {
    if (transformOf(v) === 'DeleteTransform') delete next[k]
  }
  return next
}

function docRef(path: string) {
  return {
    path,
    id: path.slice(path.lastIndexOf('/') + 1),
    get: async () => ({
      id: path.slice(path.lastIndexOf('/') + 1),
      exists: store.has(path),
      data: () => store.get(path),
      ref: docRef(path),
    }),
    set: async (data: Data, options?: { merge?: boolean }) => {
      store.set(path, options?.merge ? merged(store.get(path) ?? {}, data) : merged({}, data))
    },
    update: async (data: Data) => {
      if (!store.has(path)) throw new Error(`No document to update: ${path}`)
      store.set(path, merged(store.get(path) ?? {}, data))
    },
    delete: async () => {
      store.delete(path)
    },
    collection: (sub: string) => query(`${path}/${sub}`),
  }
}

interface FakeQuery {
  where: (field: string, op: string, value: unknown) => FakeQuery
  limit: (n: number) => FakeQuery
  orderBy: (field: string, direction?: string) => FakeQuery
  get: () => Promise<{
    docs: Array<{ id: string; data: () => Data; ref: ReturnType<typeof docRef> }>
    size: number
    empty: boolean
  }>
  doc: (id?: string) => ReturnType<typeof docRef>
  add: (data: Data) => Promise<{ id: string }>
}

function query(
  path: string,
  filters: Array<[string, string, unknown]> = [],
  max = Infinity
): FakeQuery {
  return {
    where: (f: string, op: string, v: unknown) => query(path, [...filters, [f, op, v]], max),
    limit: (n: number) => query(path, filters, n),
    // the order of the fake's results is the order things were put in
    orderBy: () => query(path, filters, max),
    get: async () => {
      // Firestore refuses a query whose `in` lists multiply past 30 (its disjunction limit)
      const disjunctions = filters
        .filter(([, op]) => op === 'in')
        .reduce((n, [, , v]) => n * (Array.isArray(v) ? v.length : 1), 1)
      if (disjunctions > 30) {
        throw new Error(
          `INVALID_ARGUMENT: Too many disjunctions after normalization (${disjunctions} > 30)`
        )
      }
      const prefix = `${path}/`
      const docs = [...store.entries()]
        .filter(([p]) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
        .filter(([, d]) => filters.every(([f, op, v]) => compare(d[f], op, v)))
        .slice(0, max)
        .map(([p, d]) => ({ id: p.slice(prefix.length), data: () => d, ref: docRef(p) }))
      return { docs, size: docs.length, empty: docs.length === 0 }
    },
    doc: (id?: string) => docRef(`${path}/${id ?? `auto${++autoId}`}`),
    add: async (data: Data) => {
      const id = `auto${++autoId}`
      store.set(`${path}/${id}`, stamped(data))
      return { id }
    },
  }
}

/** Transactions wait for the one before them, as Firestore's do on the same document. */
let chain: Promise<void> = Promise.resolve()

export const fakeFirestore = {
  batch: () => {
    const ops: Array<() => void> = []
    return {
      set: (
        ref: { set: (d: Data, o?: { merge?: boolean }) => Promise<void> },
        data: Data,
        options?: { merge?: boolean }
      ) => void ops.push(() => void ref.set(data, options)),
      delete: (ref: { path: string }) => void ops.push(() => store.delete(ref.path)),
      commit: async () => ops.forEach((op) => op()),
    }
  },
  doc: (path: string) => docRef(path),
  getAll: (...refs: Array<ReturnType<typeof docRef>>) => Promise.all(refs.map((r) => r.get())),
  /** The document and everything under it. */
  recursiveDelete: async (ref: { path: string }) => {
    for (const key of [...store.keys()]) {
      if (key === ref.path || key.startsWith(`${ref.path}/`)) store.delete(key)
    }
  },
  collection: (path: string) => query(path),
  runTransaction: <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
    const run = chain.then(() =>
      fn({
        get: async (ref: { get: () => Promise<unknown> }) => ref.get(),
        set: (
          ref: { set: (d: Data, o?: { merge?: boolean }) => Promise<void> },
          data: Data,
          options?: { merge?: boolean }
        ) => void ref.set(data, options),
      })
    )
    chain = run.then(
      () => undefined,
      () => undefined
    )
    return run
  },
}

/** A storage bucket that keeps files in memory. A missing file fails the way storage does: code 404. */
export const fakeBucket = {
  file: (key: string) => ({
    save: async (data: Buffer, options?: { contentType?: string }) => {
      files.set(key, { data, contentType: options?.contentType })
    },
    download: async (): Promise<[Buffer]> => {
      const file = files.get(key)
      if (!file) throw Object.assign(new Error('No such object'), { code: 404 })
      return [file.data]
    },
    delete: async () => {
      files.delete(key)
    },
  }),
}
