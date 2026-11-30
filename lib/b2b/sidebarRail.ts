/**
 * The dashboard menu on a computer is a narrow rail of icons. It opens to the full
 * menu while the pointer (or keyboard focus) is on it, and can be pinned open.
 *
 * Pure rules, so what opens it is unit-tested. (The page offset lives in the layout as
 * literal class names: Tailwind only generates classes it finds in app/ and components/,
 * not in lib/.)
 */

export const SIDEBAR_PINNED_KEY = 'nuroo:b2b:sidebar-pinned'

/** Pinned open by default? No — the rail is the default, like in the products people know. */
const SIDEBAR_PINNED_DEFAULT = false

export function readPinned(storage: Pick<Storage, 'getItem'> | null | undefined): boolean {
  try {
    const raw = storage?.getItem(SIDEBAR_PINNED_KEY)
    if (raw === '1') return true
    if (raw === '0') return false
  } catch {
    /* storage can be blocked (private window): use the default */
  }
  return SIDEBAR_PINNED_DEFAULT
}

export function writePinned(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  pinned: boolean
): void {
  try {
    storage?.setItem(SIDEBAR_PINNED_KEY, pinned ? '1' : '0')
  } catch {
    /* not being able to remember it is fine */
  }
}

/** Is the full menu showing right now? */
export function isRailExpanded(state: {
  pinned: boolean
  hovering: boolean
  focused: boolean
}): boolean {
  return state.pinned || state.hovering || state.focused
}
