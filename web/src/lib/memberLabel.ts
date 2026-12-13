/**
 * A person's name on a record: "(me)" for the viewer, else "(left)" when they are not among the room's current
 * active members. `activeIds` is undefined while the room is still loading, so nobody is marked "left" yet.
 */
export function memberLabel(person: { id: number; name: string }, activeIds: readonly number[] | undefined, meId?: number): string {
  if (person.id === meId) return `${person.name} (me)`
  if (activeIds && !activeIds.includes(person.id)) return `${person.name} (left)`
  return person.name
}
