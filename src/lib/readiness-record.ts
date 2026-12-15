// ---------------------------------------------------------------------------
// THE READINESS CHECK-IN'S RECORD AND THE COACH'S LINE (readiness.ts decides; this holds what today's answers were).
// No heavy imports: App tells the coach without loading the decision module.
// ---------------------------------------------------------------------------

export interface ReadinessAnswers {
  sleep: 'good' | 'ok' | 'poor'
  energy: 'good' | 'ok' | 'low'
  soreness: 'none' | 'some' | 'very'
  stress: 'low' | 'some' | 'high'
}
export type ReadinessQuestion = keyof ReadinessAnswers
export const READINESS_QUESTIONS: readonly ReadinessQuestion[] = ['sleep', 'energy', 'soreness', 'stress']

export type ReadinessOutcome = 'skipped' | 'as_planned' | 'offered' | 'applied' | 'declined' | 'hurts' | 'undone'

/** What this phone remembers about today's check-in (no migration: the answers are today's, and only today's). */
export interface ReadinessRecord {
  date: string
  answers: Partial<ReadinessAnswers>
  outcome: ReadinessOutcome
  from: 'screen' | 'chat'
}

const OUTCOME_WORDS: Record<ReadinessOutcome, string> = {
  skipped: 'he skipped it',
  as_planned: 'the app said to train as planned',
  offered: 'the app offered a lighter session (main lift kept, fewer sets, effort capped at RPE 7); he has not answered it',
  applied: 'he took the lighter session (main lift kept, fewer sets, effort capped at RPE 7)',
  declined: 'the app offered a lighter session and he chose to train as planned',
  hurts: 'he said something hurts, and the app asked its pain questions instead',
  undone: 'he took the lighter session, then put the full session back',
}

/** One line for the coach's facts, or '' when there is no check-in today. Facts only: no advice, nothing to repeat. */
export function readinessCoachLine(record: ReadinessRecord | null, today: string): string {
  if (!record || record.date !== today) return ''
  const said = READINESS_QUESTIONS.filter(q => record.answers[q]).map(q => `${q} ${String(record.answers[q]).replace('very', 'very sore')}`)
  return `TODAY'S CHECK-IN (${record.from === 'chat' ? 'from what he told you' : 'his own taps before the session'}): ${said.length > 0 ? said.join(', ') : 'no answers'}; ${OUTCOME_WORDS[record.outcome]}. Do not ask him again how he slept or feels today, and never offer a second lighter session.`
}
