/**
 * With a single branch there is nothing to choose: pickers and filters stay out of the way, and
 * what is created belongs to that branch. Returns its id, or '' when there are none or several.
 */
export function soleBranchId(branches: ReadonlyArray<{ id: string }>): string {
  return branches.length === 1 ? branches[0].id : ''
}
