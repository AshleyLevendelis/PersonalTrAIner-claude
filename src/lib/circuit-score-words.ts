// ---------------------------------------------------------------------------
// THE CIRCUIT SCORE'S WORDS (circuit scoring, 19 Dec 2026, Builder C1): every sentence the score sheet and the coach's
// score card say, in one place, listed in BACKLOG for Ashley's sign-off (his band: what the app says). No judgement word
// anywhere (no "better", "worse", "PB", "well done"): today sits beside last time and he reads it himself.
// ---------------------------------------------------------------------------
const mmss = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`

export const CIRCUIT_SCORE_WORDS = {
  yourScore: 'your score',
  ask: (format: 'rounds' | 'amrap' | 'emom' | 'fortime') => format === 'amrap' ? 'Rounds you finished, plus any reps into the next one.'
    : format === 'fortime' ? 'Your time, or the rounds you finished if you hit the cap.'
      : format === 'emom' ? 'Minutes you finished on time.' : 'Rounds you finished.',
  rounds: 'Rounds',
  extraReps: 'Extra reps',
  time: 'Time',
  minutes: 'Minutes',
  seconds: 'Seconds',
  capped: (capSeconds: number) => `You hit the ${mmss(capSeconds)} cap.`,
  roundsFinished: 'Rounds finished',
  roundsDone: 'Rounds done',
  minutesDone: 'Minutes done',
  /** A circuit ended inside a round (22 Dec 2026): the moves past his last whole one. A class counts only these. */
  movesDone: 'Moves done',
  movesInto: 'Moves into the next round',
  howHard: 'How hard was it? (optional)',
  stationsToggle: 'Each station (optional)',
  stationsHint: "Per round. Leave any blank. A weight here goes into that lift's history.",
  save: 'Save score',
  saved: 'Saved',
  failed: "That didn't save on this phone. Try again.",
  // For Time with no timer: he says which it was (22 Dec 2026).
  finishedIn: 'Finished in',
  hitCap: 'Hit the cap',
  // A score there already (22 Dec 2026).
  replaces: (was: string) => `You saved ${was} today. Saving changes it.`,
  saveChange: 'Save the change',
  changed: 'Changed',
  scoreChanged: 'Score changed',
  remove: 'Delete this score',
  removeAsk: 'Delete this score? Its log comes off that day too.',
  removeYes: 'Delete',
  removeNo: 'Keep it',
  removed: (name: string) => `${name}: score deleted.`,
  removeFailed: "That didn't delete, so nothing has changed. Check your signal and try again.",
  /** A past day whose sets could not be read: their numbers are not known, so a weight could land on top of one. */
  dayUnread: "I couldn't read that day's sets, so nothing was saved. Check your signal and try again.",
  // The coach's card (propose_circuit_score).
  coachLead: (name: string, score: string) => `save ${score} as your score for ${name}?`,
  coachChange: (name: string, was: string, score: string) => `change your score for ${name} from ${was} to ${score}?`,
  coachNone: "I couldn't find a circuit of yours from today to put that score on. Start one from the chat and its score goes on at the end.",
  coachUnread: (format: 'rounds' | 'amrap' | 'emom' | 'fortime') => format === 'amrap' ? 'How many rounds did you finish, and any reps into the next one?'
    : format === 'fortime' ? 'What was your time, or how many rounds did you finish before the cap?'
      : format === 'emom' ? 'How many minutes did you finish on time?' : 'How many rounds did you finish?',
}
