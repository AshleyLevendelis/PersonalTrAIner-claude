// ---------------------------------------------------------------------------
// "THAT LOOKED EASY" (his playbook of 19 Dec 2026, section 4: "Weight progression: automatic for normal steps; it ASKS
// when a lift looks clearly too easy"). A leaf: the card (progression-engine.ts decides, ExerciseRow asks) and the coach's
// facts (coach-load-source.ts) say the same question in the same words.
// ---------------------------------------------------------------------------

/** One normal step, or two, both inside one session's cap. `why`: 3+ over the top on the last set, or two silent tops. */
export interface EasyAsk { smallKg: number; largeKg: number; smallStepKg: number; largeStepKg: number; why: 'past_top' | 'top_twice' }

/** The question, from the two steps (new wording, for his sign-off: his playbook's words, said on the day it is asked). */
export function easyAskQuestion(a: Pick<EasyAsk, 'smallStepKg' | 'largeStepKg'>): string {
  return `That looked easy last time. Go up ${a.smallStepKg} kg or ${a.largeStepKg} kg today?`
}

/** His answer to today's question for one lift: the step he picked, only while the card still asks and only one of its two. */
export function pickedEasyStep(ask: Pick<EasyAsk, 'smallKg' | 'largeKg'> | undefined, picked: number | undefined): number | null {
  if (!ask || picked == null) return null
  return Math.abs(picked - ask.smallKg) < 1e-9 || Math.abs(picked - ask.largeKg) < 1e-9 ? picked : null
}
