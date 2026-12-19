// ---------------------------------------------------------------------------
// "THAT LOOKED EASY" (his playbook of 19 Dec 2026, section 4: "Weight progression: automatic for normal steps; it ASKS
// when a lift looks clearly too easy"). A leaf: the card (progression-engine.ts decides, ExerciseRow asks) and the coach's
// facts (coach-load-source.ts) say the same question in the same words.
// ---------------------------------------------------------------------------

/** One normal step, or two, both inside one session's cap. `why`: 3+ over the top on the last set, or two silent tops. */
export interface EasyAsk { smallKg: number; largeKg: number; smallStepKg: number; largeStepKg: number; why: 'past_top' | 'top_twice'
  /** A dumbbell lift: every weight is per hand, and the question and buttons say "a hand" (the lead's re-review, item 2). */
  perHand?: boolean }

/** The question, from the two steps (new wording, for his sign-off: his playbook's words, said on the day it is asked). */
export function easyAskQuestion(a: Pick<EasyAsk, 'smallStepKg' | 'largeStepKg' | 'perHand'>): string {
  return `That looked easy last time. Go up ${a.smallStepKg} kg or ${a.largeStepKg} kg${a.perHand ? ' a hand' : ''} today?`
}

/** One answer's button: the step and the weight the row will show ("+2 kg (24 kg a hand)" for a dumbbell lift). */
export function easyAskButton(step: number, kg: number, perHand?: boolean): string {
  return `+${step} kg (${kg} kg${perHand ? ' a hand' : ''})`
}

/**
 * THE TWO ANSWERS AS THE ROW WILL SHOW THEM (the lead's re-review of W6, item 2): each answer through the row's own weight
 * function (`shownKg`: the kit ceiling, a stated heaviest dumbbell, the table), so a button never names a weight the row
 * then clamps. Null when both land on the same weight: there is no choice to ask about. `lastKg` is what he lifted.
 */
export function easyAskAsShown(ask: EasyAsk, lastKg: number, shownKg: (kg: number) => number | null | undefined, perHand: boolean): EasyAsk | null {
  const small = shownKg(ask.smallKg) ?? ask.smallKg
  const large = shownKg(ask.largeKg) ?? ask.largeKg
  if (!(large > small + 1e-9)) return null
  const step = (kg: number) => Math.round((kg - lastKg) * 100) / 100
  return { ...ask, smallKg: small, largeKg: large, smallStepKg: step(small), largeStepKg: step(large), ...(perHand ? { perHand: true } : {}) }
}

/** The card's line when the kit leaves only one answer (new wording, for his sign-off): no question, the weight it is.
 *  `note` is the question's own line ("Every set at 10 reps two sessions running: pick your step below."). */
export function easyAskClampedNote(note: string, kg: number, lastKg: number, perHand: boolean): string {
  const w = `${kg} kg${perHand ? ' a hand' : ''}`
  const tail = kg > lastKg + 1e-9 ? `up to ${w} today, the heaviest you have.` : `held at ${w}, the heaviest you have. The reps go up instead.`
  return note.replace(/pick your step below\.$/, tail)
}

/** His answer to today's question for one lift: the step he picked, only while the card still asks and only one of its two. */
export function pickedEasyStep(ask: Pick<EasyAsk, 'smallKg' | 'largeKg'> | undefined, picked: number | undefined): number | null {
  if (!ask || picked == null) return null
  return Math.abs(picked - ask.smallKg) < 1e-9 || Math.abs(picked - ask.largeKg) < 1e-9 ? picked : null
}
