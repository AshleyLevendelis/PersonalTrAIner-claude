// ---------------------------------------------------------------------------
// AN UNPROMPTED MESSAGE NAMES ONLY WHAT TODAY'S CARD HOLDS (3 Dec 2026, Ashley's live reports; reshaped on the lead's
// review the same day).
//
// The 11:00 reminder said "we have heavy squats on tap today to build that lower body drive" on a day that held no
// squat; another morning named "Backpack Row" when his session held Dumbbell Rows. His 6 Nov ruling is "Coach writes,
// app checks", and the check looked at numbers, foods and the part of the day, never at an exercise.
//
// THE FACTS are TODAY'S CARD AS SHOWN: the session's name and every exercise on it, each with its movement pattern, its
// primary muscles and its kit (Home sends them ahead; the chat sends them with the opener). A moment about something
// else (the stuck lift, the week's bests) is allowed exactly that lift and nothing on today's card; that is what let
// "heavy squats" through on a pull day when a squat best was logged that week.
//
// THE RULE, per kind of word in the coach's line:
//   - an exercise word (squat, RDL, rows, pulldowns) must be a word of an exercise the facts name, or its short name;
//   - a word that is only an exercise as part of a name (press, fly, dip, carry, swing, clean, run, ride, raise) counts
//     only inside that name ("leg press", "kettlebell swing"); "a clean session" names nothing;
//   - a kit word (dumbbells, barbell, backpack) must be kit or a name word of the facts, singular or plural either way;
//   - a body part (chest, quads, triceps) must be a primary muscle of today's exercises; "legs", "lower body" and
//     "leg day" need a leg muscle, "upper body" an upper one; "push day" and "pull day" need that pattern or name.
// One word outside the facts refuses the line, and the warm fixed sentence goes instead.
//
// EARNED PRAISE (his 6 Nov "Warm coach: earned praise tied to a fact"): praise is allowed only when the moment itself is
// a win (a best, a session done, a week on plan) and the praising sentence names that win.
//
// Zero imports: the chat function, the reminder sender (Deno) and the gates (Node) read the same file.
// ---------------------------------------------------------------------------

export interface TodayExercise { name: string; pattern?: string | null; muscles?: string[] | null; kit?: string[] | null }
export interface TrainingFacts {
  /** Today's session name, when the moment is about today's card. */
  session?: string | null
  /** Every exercise on today's card, when the moment is about it. */
  exercises?: TodayExercise[]
  /** Names the moment itself is about (the stuck lift, a best, a class): name words only, never muscles. */
  extra?: (string | null | undefined)[]
}

/** One word as both sides read it: lower case, no hyphen or apostrophe, a plural made singular. */
function stem(w: string): string {
  let t = w.toLowerCase().replace(/['’-]/g, '')
  if (t === 'calves') return 'calf'
  if (/sses$/.test(t)) return t.slice(0, -2)
  if (t.length > 3 && /s$/.test(t) && !/ss$/.test(t)) t = t.slice(0, -1)
  return t
}
function tokens(text: string): string[] {
  // "pull ups", "chin-ups", "push ups", "step ups" and "sit ups" are one word either way (the lead's re-review, N5).
  // ...only when plural, counted or hyphenated: "time to step up", "sit up tall", "push up that weight" name nothing.
  const joined = text.toLowerCase().replace(/[’']/g, '')
    .replace(/\b(pull|chin|push|step|sit)\s+ups\b/g, '$1ups')
    .replace(/(\d\s*)(pull|chin|push|step|sit)\s+up\b/g, '$1$2up')
  return joined.replace(/(\w)-(\w)/g, '$1$2').split(/[^a-z0-9]+/).filter(Boolean).map(stem)
}

/** Short names people use for an exercise, from words of its name. */
const SHORT: [string[], string][] = [[['romanian', 'deadlift'], 'rdl'], [['stiff', 'leg'], 'sldl'], [['overhead', 'press'], 'ohp'], [['pull', 'up'], 'pullup'], [['chin', 'up'], 'chinup'], [['push', 'up'], 'pushup']]

/** Exercise words that stand on their own. */
const MOVES = new Set(['squat', 'deadlift', 'lunge', 'rdl', 'sldl', 'ohp', 'thrust', 'bench', 'row', 'pulldown', 'pullup', 'chinup', 'curl', 'pushup', 'pushdown', 'stepup', 'kickback', 'shrug', 'plank', 'crunch', 'burpee', 'situp', 'deadbug', 'facepull', 'thruster'])
/** Words that are an exercise only inside a name: two words, both needed. */
const PAIRS: [string, string][] = [
  ['bench', 'press'], ['leg', 'press'], ['overhead', 'press'], ['shoulder', 'press'], ['chest', 'press'], ['military', 'press'], ['floor', 'press'], ['push', 'press'],
  ['chest', 'fly'], ['cable', 'fly'], ['farmer', 'carry'], ['kettlebell', 'swing'], ['power', 'clean'], ['lateral', 'raise'], ['calf', 'raise'], ['front', 'raise'],
  ['leg', 'extension'], ['tricep', 'extension'], ['leg', 'curl'], ['hip', 'thrust'], ['face', 'pull'], ['box', 'jump'], ['split', 'squat'], ['tricep', 'dip'], ['bench', 'dip'], ['jump', 'rope'], ['glute', 'bridge'],
]
const KIT = new Set(['barbell', 'dumbbell', 'kettlebell', 'backpack', 'band', 'cable', 'machine', 'smith', 'sled', 'bike', 'rower', 'treadmill', 'ezbar', 'trapbar'])
const BODY: Record<string, string[]> = {
  chest: ['chest', 'pec', 'pectoral'], tricep: ['tricep'], bicep: ['bicep', 'brachiali'], shoulder: ['shoulder', 'deltoid', 'delt'], delt: ['deltoid', 'delt', 'shoulder'],
  quad: ['quad', 'quadricep'], quadricep: ['quad', 'quadricep'], glute: ['glute'], hamstring: ['hamstring'], calf: ['calf', 'gastrocnemiu', 'soleu'],
  lat: ['lat'], arm: ['bicep', 'tricep', 'forearm', 'brachiali'], core: ['core', 'ab', 'oblique', 'rectu', 'transverse', 'abdominal'], ab: ['core', 'ab', 'oblique', 'rectu', 'abdominal'],
  trap: ['trap'], pec: ['chest', 'pec', 'pectoral'],
}
const LEG_MUSCLES = ['quad', 'quadricep', 'glute', 'hamstring', 'calf', 'gastrocnemiu', 'soleu', 'adductor', 'leg']
const UPPER_MUSCLES = ['chest', 'pec', 'pectoral', 'tricep', 'bicep', 'shoulder', 'deltoid', 'lat', 'rhomboid', 'trap', 'forearm']
/** Session types: each with what in the facts makes it true. */
const SESSION_PHRASES: [string[], (f: Read) => boolean][] = [
  [['leg', 'day'], f => f.muscleHas(LEG_MUSCLES)], [['lower', 'body'], f => f.muscleHas(LEG_MUSCLES)], [['upper', 'body'], f => f.muscleHas(UPPER_MUSCLES)],
  [['push', 'day'], f => f.names.has('push') || f.patterns.some(p => /push/.test(p))], [['pull', 'day'], f => f.names.has('pull') || f.patterns.some(p => /pull/.test(p))],
  [['full', 'body'], f => f.names.has('full')],
]
const SESSION_WORDS = new Set(['cardio', 'conditioning', 'interval', 'hiit', 'circuit'])

/** Words that make a body part the session's focus: after it ("chest day", "legs today") or before it ("hitting chest"). */
const FOCUS_AFTER = new Set(['day', 'session', 'workout', 'focu', 'work'])
/** A training verb makes the body part its object (the lead's re-review of 2478c84): "build that chest", "grow those quads". */
const TRAIN_VERBS = new Set(['build', 'building', 'grow', 'growing', 'hit', 'hitting', 'work', 'working', 'train', 'training', 'blast', 'blasting', 'smash', 'smashing', 'target', 'targeting', 'targetting'])
const DETERMINERS = new Set(['that', 'those', 'the', 'your', 'some', 'my', 'this', 'these', 'on', 'big', 'bigger'])
const isBody = (w: string | undefined) => !!w && (w === 'leg' || !!BODY[w])
function asFocus(ts: string[], i: number): boolean {
  if (FOCUS_AFTER.has(ts[i + 1] ?? '')) return true
  // The verb right before it, or before one or two words like "that", "those", "your".
  for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
    if (TRAIN_VERBS.has(ts[j])) return true
    if (!DETERMINERS.has(ts[j])) break
  }
  // Paired with another body part: "chest and shoulders".
  return (ts[i + 1] === 'and' && isBody(ts[i + 2])) || (ts[i - 1] === 'and' && isBody(ts[i - 2]))
}

interface Read { names: Set<string>; muscles: Set<string>; patterns: string[]; muscleHas: (ws: string[]) => boolean }

function read(f: TrainingFacts): Read {
  const names = new Set<string>()
  const add = (t: string | null | undefined) => {
    if (!t) return
    const ts = tokens(t)
    ts.forEach(x => names.add(x))
    for (const [words, short] of SHORT) if (words.every(w => ts.includes(w))) names.add(short)
  }
  add(f.session)
  for (const e of f.exercises ?? []) { add(e.name); (e.kit ?? []).forEach(add) }
  ;(f.extra ?? []).forEach(add)
  const muscles = new Set<string>()
  // A REAR deltoid (a face pull's) is the back of the shoulder: it never makes a "shoulders" session.
  for (const e of f.exercises ?? []) for (const m of e.muscles ?? []) (/\brear\b/i.test(m) ? ['reardelt'] : tokens(m)).forEach(x => muscles.add(x))
  const patterns = (f.exercises ?? []).map(e => (e.pattern ?? '').toLowerCase())
  return { names, muscles, patterns, muscleHas: ws => ws.some(w => muscles.has(w)) }
}

/**
 * The first training word in a coach-written line that the facts do not hold, or null.
 */
export function strayTrainingWord(line: string, facts: TrainingFacts): string | null {
  const f = read(facts)
  const ts = tokens(line)
  const used = new Set<number>()
  // Two-word names and session types first, so their words are not read again on their own.
  for (const [a, b] of PAIRS) {
    for (let i = 0; i + 1 < ts.length; i++) {
      if (ts[i] === a && ts[i + 1] === b && !used.has(i)) {
        used.add(i); used.add(i + 1)
        if (!(f.names.has(a) && f.names.has(b))) return `${a} ${b}`
      }
    }
  }
  for (const [[a, b], ok] of SESSION_PHRASES) {
    for (let i = 0; i + 1 < ts.length; i++) {
      if (ts[i] === a && ts[i + 1] === b && !used.has(i)) {
        used.add(i); used.add(i + 1)
        // The session's own name says it too ("Lower Body Strength" is a lower body day).
        if (!ok(f) && !(f.names.has(a) && f.names.has(b))) return `${a} ${b}`
      }
    }
  }
  for (let i = 0; i < ts.length; i++) {
    if (used.has(i)) continue
    const w = ts[i]
    if (MOVES.has(w) || KIT.has(w) || SESSION_WORDS.has(w)) { if (!f.names.has(w)) return w; continue }
    // A BODY PART IS CHECKED ONLY AS THE SESSION'S FOCUS (the lead's re-review, N4): "leg day", "hitting chest today",
    // "chest session". As a form cue ("chest up", "leg drive", "squeeze your lats", "brace your core") it claims nothing.
    if (w !== 'leg' && !BODY[w]) continue
    if (!asFocus(ts, i)) continue
    if (w === 'leg') { if (!f.muscleHas(LEG_MUSCLES)) return w; continue }
    if (!f.muscleHas(BODY[w])) return w
  }
  return null
}

/** Praise of HIM, his week or his work. */
const PRAISE = /\b(?:loving|love how|so proud|proud of you|crushing|crushed|killing it|smashing|smashed|nailing|nailed|on fire|beast|impressive|great work|nice work|good work|well done|solid|strong week|looking strong|looking great|been looking|incredible|amazing|awesome|legend|unstoppable|brilliant)\b/i

/**
 * Praise in a line, kept only when the moment is a win and the praising sentence names it. `win` is the words the win
 * can be named by (a best's lift, "session", "week"), or null when the moment is no win. Returns the praise word that
 * fails, or null.
 */
export function unfoundedPraise(line: string, win: string[] | null): string | null {
  for (const sentence of line.split(/(?<=[.!?])\s+/)) {
    const m = PRAISE.exec(sentence)
    if (!m) continue
    if (!win || win.length === 0) return m[0]
    const said = new Set(tokens(sentence))
    if (!win.some(w => tokens(w).every(t => said.has(t)))) return m[0]
  }
  return null
}

/** Reads the card a phone sent with an opener, keeping only well-formed words: anything malformed is simply absent. */
export function readTrainingFacts(raw: unknown): TrainingFacts {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const word = (v: unknown, max = 80) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)
  const words = (v: unknown) => (Array.isArray(v) ? v.map(w => word(w, 40)).filter((w): w is string => !!w).slice(0, 8) : [])
  const exercises = Array.isArray(r.exercises)
    ? r.exercises.slice(0, 20).map(x => {
      const e = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
      return { name: word(e.name) ?? '', pattern: word(e.pattern, 40), muscles: words(e.muscles), kit: words(e.kit) }
    }).filter(e => e.name)
    : []
  return { session: word(r.session), exercises }
}

/** An opener is a win only when the app's own sentence names a best; praise must then name the best. */
export function openerWin(fixed: string): string[] | null {
  return /\b(?:new best|personal best|PR)\b/i.test(fixed) ? ['best'] : null
}
