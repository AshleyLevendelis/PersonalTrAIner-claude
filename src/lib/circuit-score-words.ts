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
  howHard: 'How hard was it? (optional)',
  stationsToggle: 'Each station (optional)',
  stationsHint: "Per round. Leave any blank. A weight here goes into that lift's history.",
  save: 'Save score',
  saved: 'Saved',
  failed: "That didn't save on this phone. Try again.",
  // The coach's card (propose_circuit_score).
  coachLead: (name: string) => `Save this score for ${name}?`,
  coachNone: "I couldn't find a circuit of yours from today to put that score on. Start one from the chat and its score goes on at the end.",
  coachUnread: (format: 'rounds' | 'amrap' | 'emom' | 'fortime') => format === 'amrap' ? 'How many rounds did you finish, and any reps into the next one?'
    : format === 'fortime' ? 'What was your time, or how many rounds did you finish before the cap?'
      : 'How many rounds did you finish?',
}
