import { resolveExerciseName } from './set-parse'
import type { ExerciseSetLog } from './types'

// ---------------------------------------------------------------------------
// DELETE ONE LOGGED SET FROM THE CHAT (Batch 2 item 4, 4 Dec 2026; the app inventory GAP-EXA-01 / GAP-CHT-09). The
// Exercise screen deletes a set on TODAY's grid (SetGrid's two-tap delete); the coach could not ("a wrong set is
// corrected by telling you"). This decides which set his words mean, or what to ask:
//   - THE EXERCISE is one on TODAY's own log (the 15 Sep rule: a correction points at what the app wrote down, never at a
//     name the model offers), read from his words; one exercise logged today needs no name.
//   - THE SET is read from his words: "set 3", "the third", "the last one", "the extra set", a warm-up. With one set on
//     that exercise it is that set. Otherwise he is asked which, every candidate named with its numbers.
//   - TODAY ONLY, like the screen. A drop belongs to its set and is named as one.
// In its own file so the Exercise screen never downloads the message reader (test:bundle).
// ---------------------------------------------------------------------------

export type SetDeleteDecision =
  | { kind: 'delete'; row: ExerciseSetLog; line: string }
  | { kind: 'ask'; say: string }

const ORDINALS: Record<string, number> = { first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, fifth: 5, '5th': 5, sixth: 6, '6th': 6 }

/** "Set 3 · 80 kg × 8", "Warm-up 1 · 40 kg × 8", "Set 2 drop · 60 kg × 10", "Set 1 · bodyweight × 12", "Set 1 · 40 s". */
export function setLine(row: ExerciseSetLog): string {
  const kind = row.is_warmup ? `Warm-up ${row.set_number}` : (row.drop_index ?? 0) > 0 ? `Set ${row.set_number} drop` : `Set ${row.set_number}`
  const load = row.is_bodyweight || !(row.weight_kg > 0) ? 'bodyweight' : `${row.weight_kg} kg`
  const amount = row.unit === 'seconds' ? `${row.reps_completed} s` : row.unit === 'meters' ? `${row.reps_completed} m` : `${row.reps_completed}`
  return row.unit === 'seconds' || row.unit === 'meters' ? `${kind} · ${amount}` : `${kind} · ${load} × ${amount}`
}

function setFromWords(said: string): { n?: number; last?: boolean; warmup?: boolean } {
  const t = said.toLowerCase()
  const warmup = /\bwarm[- ]?ups?\b/.test(t)
  const num = /\bset\s*(?:number\s*)?(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)\s+set\b/.exec(t)
  if (num) return { n: Number(num[1] ?? num[2]), warmup }
  for (const [w, n] of Object.entries(ORDINALS)) if (new RegExp(`\\b${w}\\b`).test(t)) return { n, warmup }
  if (/\b(?:last|final|latest|extra|most recent)\b/.test(t)) return { last: true, warmup }
  return { warmup }
}

export function decideSetDelete(input: { exercisePhrase: string; userSaid: string; todayLogs: readonly ExerciseSetLog[] }): SetDeleteDecision {
  const logs = input.todayLogs.filter(l => !!l.exercise_name)
  const names = [...new Set(logs.map(l => l.exercise_name))]
  const list = (xs: string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`
  if (names.length === 0) return { kind: 'ask', say: "I can't see any sets logged today. Sets from another day are taken off in Session history, where the whole session can be deleted." }
  let name: string | null = null
  const phrase = (input.exercisePhrase || '').trim()
  if (phrase) {
    const res = resolveExerciseName(phrase, names)
    const cands = res.resolution === 'resolved' ? [res.exerciseName] : res.resolution === 'ambiguous' ? res.candidates.map(c => c.name) : []
    const onLog = [...new Set(cands.filter(n => names.includes(n)))]
    if (onLog.length === 1) name = onLog[0]
  }
  // A NAME HE GAVE THAT IS NOT ON TODAY'S LOG IS ASKED ABOUT, never read as the one exercise that is ("delete my squat
  // set" with only curls logged must not take a curls set off).
  if (!name && phrase) return { kind: 'ask', say: `I can't see ${phrase} on today's log. Which exercise is the set on: ${list(names)}?` }
  if (!name && names.length === 1) name = names[0]
  if (!name) return { kind: 'ask', say: `Which exercise is the set on: ${list(names)}?` }
  const want = setFromWords(input.userSaid)
  const mine = logs.filter(l => l.exercise_name === name && (want.warmup ? !!l.is_warmup : !l.is_warmup))
  const ordered = [...mine].sort((a, b) => a.set_number - b.set_number || (a.drop_index ?? 0) - (b.drop_index ?? 0))
  if (ordered.length === 0) return { kind: 'ask', say: `I can't see a ${want.warmup ? 'warm-up' : 'working set'} of ${name} logged today.` }
  let pick: ExerciseSetLog | undefined
  if (want.n != null) {
    const at = ordered.filter(l => l.set_number === want.n && (l.drop_index ?? 0) === 0)
    pick = at.length === 1 ? at[0] : undefined
    if (!pick) return { kind: 'ask', say: `I can't see ${want.warmup ? 'warm-up' : 'set'} ${want.n} of ${name} today. Which one: ${list(ordered.map(setLine))}?` }
  } else if (want.last) pick = ordered[ordered.length - 1]
  else if (ordered.length === 1) pick = ordered[0]
  if (!pick) return { kind: 'ask', say: `Which set of ${name}: ${list(ordered.map(setLine))}?` }
  return { kind: 'delete', row: pick, line: `${name}: ${setLine(pick)}` }
}

export const SET_DELETE_WORDS = {
  lead: (line: string) => `Take ${line} off today's log?`,
  done: (line: string) => `Taken off: ${line}.`,
  failed: "I couldn't take that set off. Nothing has changed.",
  undoStale: 'That set has been logged again since, so I left it as it is.',
  undoFailed: "I couldn't put that set back.",
}
