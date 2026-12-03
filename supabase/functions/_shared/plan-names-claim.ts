// ---------------------------------------------------------------------------
// AN UNPROMPTED MESSAGE NAMES ONLY WHAT TODAY'S PLAN HOLDS (3 Dec 2026, Ashley's live reports).
//
// The 11:00 reminder said "we have heavy squats on tap today to build that lower body drive" on a day that held no
// squat; another morning named "Backpack Row" when his session held Dumbbell Rows. His 6 Nov ruling is "Coach writes,
// app checks", and the check (reminder-writer.ts) looked at numbers, foods, the part of the day and whether he trained,
// never at an exercise or a session type. So any training word passed. When Home had not sent today's session ahead,
// the coach was told only "today is a training day" and guessed the rest.
//
// THE RULE: every exercise, implement, session type or body-part word in a coach-written unprompted message must be in
// the facts the app gave for it (the fixed sentence, built from today's plan as the screens read it, plus the session's
// name and main lift). One that is not refuses the line, and the warm fixed sentence goes instead. Families count as
// one: "leg day" is fine of a session built around a squat, "chest" of one built around a bench press.
//
// EARNED PRAISE (his 6 Nov "Warm coach: earned praise tied to a fact"): "Loving how solid you've been looking this
// week" at 7:39 named nothing. Praise is kept only when the app's own sentence carries the fact it would be about (a
// best, a beaten target, sessions done); otherwise the line is refused.
//
// Zero imports: the chat function, the reminder sender (Deno) and the gates (Node) read the same file.
// ---------------------------------------------------------------------------

/** Lower and upper body, each as words that name it and the movements that are it. */
const LOWER_WORDS = ['leg', 'legs', 'lower body', 'lower-body', 'quad', 'quads', 'glute', 'glutes', 'hamstring', 'hamstrings', 'calf', 'calves']
const LOWER_MOVES = ['squat', 'deadlift', 'lunge', 'rdl', 'leg press', 'hip thrust', 'thrust', 'step-up', 'step up', 'leg curl', 'leg extension', 'calf raise', 'good morning', 'bridge']
const UPPER_WORDS = ['upper body', 'upper-body', 'chest', 'shoulder', 'shoulders', 'arm', 'arms', 'tricep', 'triceps', 'bicep', 'biceps', 'lats', 'pecs']
const UPPER_MOVES = ['bench', 'press', 'row', 'pull-up', 'pullup', 'pull up', 'chin-up', 'chinup', 'chin up', 'pulldown', 'pull-down', 'curl', 'dip', 'push-up', 'pushup', 'push up', 'fly', 'flye', 'pushdown', 'extension']

/** Every training word the check reads. Longest first, so "leg press" is read before "leg" and "press". */
const MOVES = [
  ...LOWER_MOVES, ...UPPER_MOVES,
  'carry', 'swing', 'snatch', 'clean', 'jerk', 'plank', 'crunch', 'sit-up', 'situp', 'burpee', 'thruster', 'farmer',
]
const IMPLEMENTS = ['barbell', 'dumbbell', 'dumbbells', 'kettlebell', 'kettlebells', 'backpack', 'band', 'bands', 'cable', 'cables', 'machine', 'smith', 'trap bar', 'sled', 'bike', 'rower', 'treadmill', 'ez bar', 'ez-bar']
const SESSION_TYPES = ['leg day', 'push day', 'pull day', 'full body', 'full-body', 'cardio', 'conditioning', 'intervals', 'hiit', 'circuit', 'mobility', 'run', 'jog', 'swim', 'ride']
const WORDS = [...new Set([...MOVES, ...IMPLEMENTS, ...SESSION_TYPES, ...LOWER_WORDS, ...UPPER_WORDS])].sort((a, b) => b.length - a.length)

function norm(t: string): string {
  return ` ${t.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim()} `
}
/** "squats", "rows", "lunges", "presses", "curls" read as their word. */
function has(hay: string, w: string): boolean {
  const esc = w.replace(/[-]/g, '[- ]?').replace(/\s/g, '\\s')
  return new RegExp(`(?:^|\\s)${esc}(?:s|es)?(?=\\s)`).test(hay)
}
const anyOf = (hay: string, ws: string[]) => ws.some(w => has(hay, w))

/** The training words a text names, longest first, each counted once (a "leg press" is not also a "leg"). */
export function trainingWordsIn(text: string): string[] {
  let hay = norm(text)
  const found: string[] = []
  for (const w of WORDS) {
    if (!has(hay, w)) continue
    found.push(w)
    const esc = w.replace(/[-]/g, '[- ]?').replace(/\s/g, '\\s')
    hay = hay.replace(new RegExp(`(?:^|\\s)${esc}(?:s|es)?(?=\\s)`, 'g'), ' ')
  }
  return found
}

/** Is this word in the facts, itself or by family (a squat session is a leg day; a bench session is chest)? */
function allowedBy(word: string, facts: string): boolean {
  if (has(facts, word)) return true
  if (word === 'leg day' || LOWER_WORDS.includes(word)) return anyOf(facts, LOWER_WORDS) || anyOf(facts, LOWER_MOVES)
  if (UPPER_WORDS.includes(word)) return anyOf(facts, UPPER_WORDS) || anyOf(facts, UPPER_MOVES)
  if (word === 'push day') return /\bpush\b/.test(facts)
  if (word === 'pull day') return /\bpull\b/.test(facts)
  return false
}

/**
 * The first training word in a coach-written line that today's facts do not hold, or null. `facts` is everything the
 * app said about today: its fixed sentence, the session's name, its main lift.
 */
export function strayTrainingWord(line: string, facts: string[]): string | null {
  const hay = norm(facts.filter(Boolean).join(' . '))
  for (const w of trainingWordsIn(line)) if (!allowedBy(w, hay)) return w
  return null
}

/** Praise of HIM, his week or his work. */
const PRAISE = /\b(?:loving|love how|so proud|proud of you|crushing|crushed|killing it|smashing|smashed|nailing|nailed|on fire|beast|impressive|great work|nice work|good work|well done|solid|strong week|looking strong|looking great|been looking|incredible|amazing|awesome|legend|unstoppable|consistent|consistency)\b/i
/** A fact in the app's own sentence that praise can be about. */
const PRAISE_FACT = /\b(?:best|beat|beating|beaten|record|PR|done|finished|completed|logged)\b|\b\d+ of \d+\b/i

/** Praise with no fact behind it in the app's own sentence; the praise word, or null. */
export function unfoundedPraise(line: string, fixed: string): string | null {
  const m = PRAISE.exec(line)
  if (!m) return null
  return PRAISE_FACT.test(fixed) ? null : m[0]
}
