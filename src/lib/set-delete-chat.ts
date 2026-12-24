import { resolveExerciseName } from './set-parse'
import { EXERCISE_DATABASE } from './exercise-db'
import type { ExerciseSetLog } from './types'
import { CIRCUIT_SET_FROM, OWN_SET_FROM, isCircuitNumber, isOwnNumber } from './circuit-sets'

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
  const kind = row.is_warmup ? `Warm-up ${row.set_number}` : (row.drop_index ?? 0) > 0 ? `Set ${row.set_number} drop` : isCircuitNumber(row.set_number) ? `Circuit set ${row.set_number - CIRCUIT_SET_FROM + 1}` : isOwnNumber(row.set_number) ? `Set ${row.set_number - OWN_SET_FROM + 1} of your own workout` : `Set ${row.set_number}`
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

// Words of a request that never name an exercise (so "delete my last set" names none, "delete my squat set" names squat).
const NOT_AN_EXERCISE = new Set(['duplicate', 'duplicated', 'working', 'warmup', 'accidental', 'mistaken', 'previous', 'delete', 'remove', 'take', 'off', 'set', 'sets', 'last', 'final', 'latest', 'extra', 'most', 'recent', 'my', 'the', 'that', 'this', 'one', 'a', 'an', 'of', 'on', 'from', 'today', 'todays', 'please', 'logged', 'log', 'wrong', 'mistake', 'by', 'accidentally', 'it', 'i', 'did', 'didn', 't', 'do', 'not', 'just', 'warm', 'up', 'warmup', 'warmups', 'ups', 'number', 'can', 'you', 'could', 'undo', 'scrap', 'drop', 'get', 'rid', 'was', 'and', 'for', 'to', 'in', 'again', 'twice', 'double', 'thanks', 'cheers', 'oops', 'actually', 'is', 'there', 'second', 'third', 'fourth', 'fifth', 'sixth', 'first', 'st', 'nd', 'rd', 'th', 'kg', 'reps', 'rep', 'x'])
const stem = (w: string) => w.replace(/(?:es|s)$/, '')
const contentWords = (said: string) => said.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 1 && !NOT_AN_EXERCISE.has(w) && !/^\d+$/.test(w)).map(stem)
// Generic words a name shares with many others: never enough on their own to say which.
const GENERIC = new Set(['barbell', 'dumbbell', 'cable', 'machine', 'smith', 'with', 'seated', 'standing', 'single', 'arm', 'leg', 'one', 'kettlebell', 'band', 'weighted', 'assisted'])

/**
 * Which exercise on today's log HIS WORDS name (the lead's review, 5 Dec 2026, the 15 Sep rule): every logged name
 * scored by its distinctive words that he said. The model's phrase only breaks a tie between names his words back.
 */
function namesHeSaid(said: string, names: string[]): { matched: string[]; namedSomething: boolean } {
  const his = new Set(contentWords(said))
  const scored = names.map(n => ({ n, score: n.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !GENERIC.has(w)).map(stem).filter(w => his.has(w)).length }))
  const best = Math.max(0, ...scored.map(x => x.score))
  // NAMING SOMETHING (the lead's re-reviews, 5 Dec 2026): a logged exercise his words back, a catalogue exercise named
  // as a PHRASE ("farmer's walk", "back squat"; a single generic word such as "back", "leg" or "row" is not one), or a
  // word he put where an exercise goes ("my squt set", "a set of squt"). "I typed the weight wrong" and "my back gave
  // out" name nothing, so the one exercise logged is still the default.
  // Read the way catalogue names are read (words of three letters or more, stemmed), so "farmer's walk" meets "Farmer's Walk".
  const t = ` ${said.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2).map(stem).join(' ')} `
  const phrase = cataloguePhrases().some(p => t.includes(` ${p} `))
  const slot = /\b([a-z]{3,})\s+sets?\b|\bsets?\s+of\s+(?:the\s+|my\s+)?([a-z]{3,})\b/.exec(said.toLowerCase().replace(/[^a-z0-9 ]+/g, ' '))
  const inSlot = slot ? (slot[1] ?? slot[2]) : null
  const slotted = !!inSlot && !NOT_AN_EXERCISE.has(inSlot) && !/^\d/.test(inSlot)
  return { matched: best > 0 ? scored.filter(x => x.score === best).map(x => x.n) : [], namedSomething: best > 0 || phrase || slotted }
}

// Words that alone name no one exercise: a body part, a kit word, a generic movement.
const TOO_GENERIC_ALONE = new Set(['back', 'leg', 'row', 'press', 'curl', 'raise', 'fly', 'push', 'pull', 'chest', 'arm', 'shoulder', 'hip', 'calf', 'core', 'up', 'down', 'over', 'front', 'side', 'lateral', 'incline', 'decline', 'reverse', 'close', 'wide', 'grip', 'high', 'low', 'walk', 'hold', 'bridge', 'step', 'jump', 'extension'])
let CATALOGUE_PHRASES: string[] | null = null
/** Every catalogue exercise as a stemmed phrase without its kit words; one-word names only when not generic alone. */
function cataloguePhrases(): string[] {
  if (!CATALOGUE_PHRASES) {
    const out = new Set<string>()
    for (const e of EXERCISE_DATABASE) {
      const words = e.name.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !GENERIC.has(w)).map(stem)
      if (words.length >= 2) out.add(words.join(' '))
      if (words.length === 1 && !TOO_GENERIC_ALONE.has(words[0])) out.add(words[0])
    }
    CATALOGUE_PHRASES = [...out]
  }
  return CATALOGUE_PHRASES
}

export function decideSetDelete(input: { exercisePhrase: string; userSaid: string; todayLogs: readonly ExerciseSetLog[] }): SetDeleteDecision {
  const logs = input.todayLogs.filter(l => !!l.exercise_name)
  const names = [...new Set(logs.map(l => l.exercise_name))]
  const list = (xs: string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`
  if (names.length === 0) return { kind: 'ask', say: "I can't see any sets logged today. Sets from another day are taken off in Session history, where the whole session can be deleted." }
  const { matched, namedSomething } = namesHeSaid(input.userSaid, names)
  let name: string | null = matched.length === 1 ? matched[0] : null
  const phrase = (input.exercisePhrase || '').trim()
  // A TIE HIS WORDS LEAVE: the model's phrase may settle it among the names he backed (or among all, when he named none).
  if (!name && phrase && (matched.length > 1 || !namedSomething)) {
    const pool = matched.length > 1 ? matched : names
    const res = resolveExerciseName(phrase, pool)
    const cands = res.resolution === 'resolved' ? [res.exerciseName] : res.resolution === 'ambiguous' ? res.candidates.map(c => c.name) : []
    const onLog = [...new Set(cands.filter(n => pool.includes(n)))]
    if (onLog.length === 1) name = onLog[0]
  }
  // A NAME HE GAVE THAT IS NOT ON TODAY'S LOG IS ASKED ABOUT, never read as the one exercise that is ("delete my squat
  // set" with only curls logged must not take a curls set off, whatever the model names).
  if (!name && namedSomething && matched.length === 0) return { kind: 'ask', say: `I can't see ${phrase || 'that'} on today's log. Which exercise is the set on: ${list(names)}?` }
  if (!name && !namedSomething && names.length === 1) name = names[0]
  if (!name) return { kind: 'ask', say: `Which exercise is the set on: ${list(matched.length > 1 ? matched : names)}?` }
  const want = setFromWords(input.userSaid)
  const named = logs.filter(l => l.exercise_name === name && (want.warmup ? !!l.is_warmup : !l.is_warmup))
  // "The last set" is the lift's own last one, never a circuit's station of it; only a circuit's are left when it has none.
  const mine = named.some(l => !l.circuit) ? named.filter(l => !l.circuit) : named
  const ordered = [...mine].sort((a, b) => a.set_number - b.set_number || (a.drop_index ?? 0) - (b.drop_index ?? 0))
  if (ordered.length === 0) return { kind: 'ask', say: `I can't see a ${want.warmup ? 'warm-up' : 'working set'} of ${name} logged today.` }
  let pick: ExerciseSetLog | undefined
  if (want.n != null) {
    const at = ordered.filter(l => (isOwnNumber(l.set_number) ? l.set_number - OWN_SET_FROM + 1 : l.set_number) === want.n && (l.drop_index ?? 0) === 0)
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
