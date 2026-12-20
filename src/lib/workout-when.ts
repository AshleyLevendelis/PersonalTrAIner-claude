// ---------------------------------------------------------------------------
// WHEN HE MEANS, FROM HIS OWN WORDS (Builder E15, 10 Dec 2026, his live report).
//
// 9:08 PM: "I don't have time to go to the gym tomorrow morning. Can you give me a workout that I can do at home or in the
// hotel room?" The coach's card said "Want me to start Hotel Room Workout now?" and "It's a separate workout: today's Push
// & Press stays on your plan". Tomorrow morning became NOW, and a session meant to REPLACE tomorrow's gym session was
// offered beside today's.
//
// THE PATTERN: a time he names is the time the workout is for. This reads it from his message, so the card never takes
// the coach's word over his: a named day or a later time today is a workout saved for that time, never "start now".
//   now        "now", "right now", "this morning" said in the morning, or no time at all: started now is allowed
//   later      "tonight", "this evening", "later", "after work": today, saved with its Start, not started now
//   day        "tomorrow (morning)", "Thursday", "on Saturday", "this weekend": that date
//   next_week  "next week" with no day: which day is asked, never guessed
// A bare weekday is the COMING one (the chat's rule since B1); today's own weekday name is today. Pure: no clock.
// ---------------------------------------------------------------------------

export type WorkoutWhen =
  | { kind: 'now' }
  | { kind: 'later'; date: string; words: string }
  | { kind: 'day'; date: string; words: string }
  | { kind: 'next_week'; words: string }

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The time his message names for the workout, or null when it names none. */
export function workoutWhen(said: string | null | undefined, today: string): WorkoutWhen | null {
  const t = String(said ?? '').toLowerCase().replace(/[’']/g, "'")
  const todayDate = new Date(`${today}T12:00:00`)
  if (!t.trim() || Number.isNaN(todayDate.getTime())) return null
  // "the day after tomorrow" before "tomorrow".
  let m = /\b(?:the\s+)?day after tomorrow\b/.exec(t)
  if (m) return { kind: 'day', date: addDays(today, 2), words: m[0] }
  m = /\btomorrow(?:\s+(?:morning|afternoon|evening|night|lunchtime|am|pm))?\b|\btmrw\b|\btmr\b/.exec(t)
  if (m) return { kind: 'day', date: addDays(today, 1), words: m[0].replace(/^tmrw?$/, 'tomorrow') }
  m = /\b(?:this|next)\s+weekend\b|\bat the weekend\b|\bon the weekend\b/.exec(t)
  if (m) {
    const toSat = (6 - todayDate.getDay() + 7) % 7
    const next = /^next/.test(m[0]) ? toSat + 7 : toSat
    return { kind: 'day', date: addDays(today, next), words: m[0] }
  }
  // A WEEKDAY IS A DAY HE NAMES FOR IT, never a plural in passing ("Muay Thai on Tuesdays", a habit), and never over
  // "today" or "tonight" in the same message (the lead's second review, 19 Dec 2026: "I've got Muay Thai on Tuesdays and
  // Thursdays, can I have a home workout today?" was set up for Tuesday).
  const forToday = /\b(?:today|tonight|this\s+(?:morning|afternoon|evening))\b/.test(t)
  m = forToday ? null : /\b(?:on\s+|this\s+|next\s+|coming\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b(?!s\b)/.exec(t)
  if (m) {
    const want = WEEKDAYS.indexOf(m[1])
    const ahead = (want - todayDate.getDay() + 7) % 7
    // "last Tuesday" points back: never a workout to plan.
    if (/\blast\s+(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/.test(t)) return null
    return ahead === 0 && !/^next/.test(m[0]) ? { kind: 'later', date: today, words: m[0].trim() } : { kind: 'day', date: addDays(today, ahead === 0 ? 7 : ahead), words: m[0].trim() }
  }
  m = /\bnext week\b|\bin a few days\b/.exec(t)
  if (m) return { kind: 'next_week', words: m[0] }
  m = /\b(?:tonight|this evening|this afternoon|later(?: on| today| tonight)?|after work|after dinner|before bed|at lunch(?:time)?|in (?:an|a couple of|a few|\d+) hours?)\b/.exec(t)
  if (m) return { kind: 'later', date: today, words: m[0] }
  m = /\b(?:right now|now|straight away|this minute|at the moment|today)\b/.exec(t)
  if (m) return { kind: 'now' }
  return null
}

/** "tomorrow morning" -> "tomorrow morning", "on thursday" -> "Thursday": how the card names the time back to him. */
export function whenWords(w: WorkoutWhen): string {
  if (w.kind === 'now') return 'now'
  const words = w.words.replace(/^on\s+/, '').replace(/^(?:this|coming)\s+(?=(?:sun|mon|tues|wednes|thurs|fri|satur)day)/, '')
  return words.replace(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/, d => d[0].toUpperCase() + d.slice(1))
}
