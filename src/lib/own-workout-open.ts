// THE WAY BACK INTO HIS OWN WORKOUT from the rest bar (22 Dec 2026): the bar is outside Exercise, so it asks, and the
// workout going on now opens itself (OwnWorkoutNow). Kept until taken, because Exercise may still be loading.
let asked = false
const listeners = new Set<() => void>()
export function requestOwnWorkoutOpen(): void { asked = true; for (const l of listeners) l() }
export function takeOwnWorkoutOpen(): boolean { const was = asked; asked = false; return was }
export function onOwnWorkoutOpen(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn) } }
