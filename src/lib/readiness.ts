// ---------------------------------------------------------------------------
// THE READINESS CHECK-IN: WHAT IT READS AND WHAT IT DECIDES (his ruling 15 Dec 2026, "When signs look off").
// Plan: docs/plans/readiness-checkin.md. Phase 2 of his three-phase coaching plan (phase 1: smart-blocks.ts).
//
// This module READS and DECIDES; it changes nothing. readiness-controller.ts is the one controller the Exercise card and
// the coach's propose_readiness_lighter go through. The signs are facts the app already keeps, read by phase 1's own
// readers (smart-blocks.ts), so there is one definition of "reps falling" and one count of a session done.
//
// EVERY THRESHOLD IS A CSCS JUDGEMENT (CLAUDE.md, his 18 Sep delegation), with its basis beside it and in BACKLOG. None
// is a measurement.
// ---------------------------------------------------------------------------

import { lighterTypesDay } from './training-format'
import type { Exercise, MesocycleWeek, UserProfile, WorkoutDay } from './types'
import { repsFallingTwiceRunning, tallySessions, type LiftSessionPoint, type SmartBlockDay } from './smart-blocks'
import { easedIntensity, easedSets, leadsSession } from './smart-blocks-apply'
import { settleWeek } from './settle-week'
import { dayFingerprint } from './lighter-today'
import { dayLengthParts } from './session-duration'
import { addDays } from './session-move'
import { READINESS_WORDS, WORKOUT_TYPE_WORDS as W } from './coach-voice'
import { READINESS_QUESTIONS, type ReadinessAnswers, type ReadinessFeeling, type ReadinessQuestion } from './readiness-record'

export { READINESS_QUESTIONS, type ReadinessAnswers, type ReadinessFeeling, type ReadinessQuestion } from './readiness-record'

// ---------------------------------------------------------------------------
// 1. THE SIGNS THAT ASK THE QUESTION
// ---------------------------------------------------------------------------

export type ReadinessSign = 'short_sleep' | 'resting_hr' | 'missed_or_hard' | 'reps_falling'

/**
 * ONE SIGN ASKS (CSCS, mine). The check-in is a question, one tap of his time, never a change: T11 asks for two signs
 * before the APP changes a week (phase 1's lighter week), and here his own answer is the second reading. A daily
 * question with no sign at all is exactly what his ruling ruled out.
 */
export const SIGNS_TO_ASK = 1
/** Missed and very hard sessions in the last seven days, counted together (his brief: "two or more"). */
const MISSED_OR_HARD_AT = 2
/** "Very hard": a session he rated 9 or 10 out of 10 (his own top band on the 1-10, session-effort.ts). */
const VERY_HARD_EFFORT = 9
const LOOK_BACK_DAYS = 7

export interface ReadinessSignInput {
  today: string
  /** Every date as the week strip classifies it (smart-blocks-facts.ts), so a session done is Home's own count. */
  days: readonly SmartBlockDay[]
  /** Each main lift's recent sessions, oldest first. */
  lifts: Record<string, LiftSessionPoint[]>
  /** Phone app only (absent = not read): heart-trends.ts recoveryFlag fired today. */
  restingHrRaised?: boolean
  /** Phone app only (absent = not read): the sleep reader's own flag, two or more short nights running. */
  shortSleepRun?: boolean
}

/** Missed sessions, and sessions rated 9-10, over the last seven days before today. */
function missedAndHard(days: readonly SmartBlockDay[], today: string): { missed: number; hard: number } {
  const from = addDays(today, -LOOK_BACK_DAYS)
  const tally = tallySessions(days, from, today)
  const missed = Math.max(0, tally.due - tally.done)
  const hard = days.filter(d => d.date >= from && d.date < today && d.worked && (d.effort ?? 0) >= VERY_HARD_EFFORT).length
  return { missed, hard }
}
export function missedOrHard(days: readonly SmartBlockDay[], today: string): number {
  const { missed, hard } = missedAndHard(days, today)
  return missed + hard
}

/**
 * WHY IT IS ASKED TODAY, IN A FEW WORDS, TRUE TO WHAT WAS SEEN (24 Dec 2026). The line used to read "your last few sessions
 * were missed or felt like a 9 or 10" whichever it was. One reason, the body's own sign first: a list of them is the wall
 * he asked to be rid of.
 */
export function readinessReason(signs: readonly ReadinessSign[], days: readonly SmartBlockDay[], today: string): string {
  const W = READINESS_WORDS.why
  const first = signs[0]
  if (first !== 'missed_or_hard') return first ? W[first] : ''
  const { missed, hard } = missedAndHard(days, today)
  return hard === 0 ? W.stop_start : missed === 0 || hard >= MISSED_OR_HARD_AT ? W.tough_sessions : W.tough_and_stop_start
}

export function readinessSigns(input: ReadinessSignInput): ReadinessSign[] {
  const signs: ReadinessSign[] = []
  if (input.shortSleepRun === true) signs.push('short_sleep')
  if (input.restingHrRaised === true) signs.push('resting_hr')
  if (missedOrHard(input.days, input.today) >= MISSED_OR_HARD_AT) signs.push('missed_or_hard')
  const recent = addDays(input.today, -28)
  if (Object.values(input.lifts).some(pts => repsFallingTwiceRunning(pts.filter(p => p.date >= recent && p.date < input.today)))) signs.push('reps_falling')
  return signs
}

// ---------------------------------------------------------------------------
// 2. WHAT HE SAYS AND WHAT IT DECIDES
//
// ON THE SCREEN, ONE TAP (his 24 Dec 2026: "I dont like this big wall of questioning"; CSCS, mine): "A bit flat" OFFERS the
// lighter session. One answer is enough because the app has already seen a sign of its own, so his is the second reading,
// and because it is an offer he can refuse: the cost of asking wrongly is one tap, and how an athlete says he feels tracks
// training load at least as well as the measures a coach can take. "Good" is a normal day.
// IN THE CHAT no sign has asked him, so his words need more behind them: the reading below.
// ---------------------------------------------------------------------------

/** Each thing he said scored 0 (good), 1 (middling), 2 (worst). */
const SCORE: { [Q in ReadinessQuestion]: Record<ReadinessAnswers[Q], number> } = {
  sleep: { good: 0, ok: 1, poor: 2 },
  energy: { good: 0, ok: 1, low: 2 },
  soreness: { none: 0, some: 1, very: 2 },
  stress: { low: 0, some: 1, high: 2 },
}

/**
 * A LIGHTER SESSION IS OFFERED IN THE CHAT (CSCS, mine; his message read the way a coach reads one, not a validated
 * cut-off): TWO OR MORE things at their worst, or the four adding up to 5 or more of 8. One bad answer alone
 * (a poor night, sore legs) is a normal training day: warm up and judge the first set. Two at their worst, or a broadly
 * flat picture, is where a session at full volume costs more recovery than it buys, and the standard autoregulation
 * answer is fewer sets at the same weights, further from failure. Answers not given (the chat reads only what he said)
 * count as good: nothing is guessed against him.
 */
export const WORST_TO_OFFER = 2
export const SCORE_TO_OFFER = 5

/**
 * TODAY, FROM THE TAP AND THE WORDS TOGETHER. "A bit flat" is a lighter day until he says he is good now; with no tap, or
 * "Good", his words decide alone.
 */
export function readinessDecision(feeling: ReadinessFeeling | undefined, answers: Partial<ReadinessAnswers>): 'lighter' | 'as_planned' {
  const { kind, score } = readinessVerdict(answers)
  if (feeling !== 'flat') return kind
  return score === 0 && Object.keys(answers).length > 0 ? 'as_planned' : 'lighter'
}

export type ReadinessVerdict = { kind: 'lighter'; score: number; worst: number } | { kind: 'as_planned'; score: number; worst: number }

export function readinessVerdict(answers: Partial<ReadinessAnswers>): ReadinessVerdict {
  let score = 0
  let worst = 0
  for (const q of READINESS_QUESTIONS) {
    const a = answers[q] as string | undefined
    if (!a) continue
    const s = (SCORE[q] as Record<string, number>)[a] ?? 0
    score += s
    if (s === 2) worst++
  }
  return { kind: worst >= WORST_TO_OFFER || score >= SCORE_TO_OFFER ? 'lighter' : 'as_planned', score, worst }
}

// ---------------------------------------------------------------------------
// 3. WHAT "LIGHTER" MEANS
// ---------------------------------------------------------------------------

/**
 * ONE DAY LIGHTER (CSCS, mine; T11's deload content applied to a single day, smaller on the main lift):
 *   - every exercise keeps its weight (nothing is re-priced: a low day is fewer sets, never a lighter bar);
 *   - a MAIN LIFT (tier 1) loses at most one working set and never goes under 2: the progression thread is kept (his 13
 *     Sep "protect the main lift" ruling for a shorter session);
 *   - every other working exercise takes about 40% fewer sets, never under 1 (phase 1's easedSets);
 *   - every working exercise's effort is capped at RPE 7, 3 reps in the tank (phase 1's easedIntensity);
 *   - warm-up and prep drills are untouched.
 */
export function readinessSets(ex: { sets: number; tier?: string; slot?: string; in_main_place?: boolean }): number {
  if (ex.tier === 'tier_0_primer') return ex.sets
  if (leadsSession(ex)) return Math.max(Math.min(2, ex.sets), ex.sets - 1)
  return easedSets({ sets: ex.sets, tier: ex.tier as never })
}

/**
 * A REHAB DRILL IS LEFT AS IT IS (the lead's review, item 4; phase 1's drop-the-extras protects it the same way, with the
 * same check, smart-blocks-live.ts rehabCheckFor): it is there for a flagged joint, and a tired day is no reason to do less
 * of what keeps the joint working. Its sets and effort are untouched.
 */
export type RehabCheck = (ex: Exercise) => boolean

export function readinessLighterDay(day: WorkoutDay, isRehab: RehabCheck = () => false): WorkoutDay {
  // No jump block on a day the signs say is off, and his format shorter and easier (P3b, the lead's review item 4).
  const typed = lighterTypesDay(day)
  return {
    ...typed,
    exercises: typed.exercises.map(ex => (ex.tier === 'tier_0_primer' || isRehab(ex) ? ex : { ...ex, sets: readinessSets(ex), intensity: easedIntensity(ex.intensity) })),
  }
}

export type ReadinessPlan =
  | { ok: true; mesocycle: MesocycleWeek[]; lines: string[]; fingerprint: string }
  | { ok: false; refusal: string }

/**
 * The trial: today's session made lighter, in words, and the plan with it done. Nothing is written. It writes the same
 * `lightened_from` mark "make it easier" writes (lighter-today.ts), so the card's own "Put the full session back" and
 * undoLighterToday both work on it. Today only: the week-balance pass is not run, as for "make it easier".
 */
export function planReadinessLighter(input: { mesocycle: MesocycleWeek[]; profile: UserProfile; weekNumber: number; dayName: string; isRehab?: RehabCheck }): ReadinessPlan {
  const { mesocycle, profile, weekNumber, dayName } = input
  const week = mesocycle.find(w => w.week_number === weekNumber)
  const day = week?.days.find(d => d.day === dayName)
  // A CLASS DAY (a format, no exercises) is a session to make lighter too, and a format or jump block eases even where the
  // lifting has nothing left to give (P3d, the lead's re-review item F).
  const typesMoved = !!day && lighterTypesDay(day) !== day
  if (!week || !day || (day.exercises.length === 0 && !typesMoved)) return { ok: false, refusal: READINESS_WORDS.noSession }
  const lighter = readinessLighterDay(day, input.isRehab)
  const changed = typesMoved || lighter.exercises.some((ex, i) => ex.sets !== day.exercises[i].sets || ex.intensity !== day.exercises[i].intensity)
  if (!changed) return { ok: false, refusal: READINESS_WORDS.nothingToLighten }
  const settled = settleWeek({ ...week, days: week.days.map(d => (d.day === dayName ? { ...lighter, lightened_today: true } : d)) }, dayName, profile, { weekBalance: false })
  const after = settled.week.days.find(d => d.day === dayName)
  if (!after) return { ok: false, refusal: READINESS_WORDS.noSession }
  const planned: WorkoutDay = { ...day }
  delete planned.lightened_from
  delete planned.lightened_today
  const marked: WorkoutDay = { ...after, lightened_from: { planned: day.lightened_from?.planned ?? planned, left: dayFingerprint(after) } }
  const finalWeek: MesocycleWeek = { ...settled.week, days: settled.week.days.map(d => (d.day === dayName ? marked : d)) }
  const lines: string[] = []
  for (const ex of after.exercises) {
    const was = day.exercises.find(e => e.name === ex.name)
    if (was && (was.sets ?? 0) !== (ex.sets ?? 0)) lines.push(`${ex.name}: ${was.sets} → ${ex.sets} ${ex.sets === 1 ? 'set' : 'sets'}`)
  }
  lines.push(READINESS_WORDS.effortLine)
  const before = dayLengthParts(day).workMinutes
  const now = dayLengthParts(after).workMinutes
  if (now < before) lines.push(`About ${before} → ${now} min.`)
  for (const key of ['plannedActivity', 'recommendedCardio'] as const) {
    const was = day[key], is = after[key]
    if (was?.format && is?.format?.lightened && !was.format.lightened) lines.push(`${is.activity}: ${was.duration} → ${is.duration} min. ${W.lighterFormat}`)
  }
  return { ok: true, mesocycle: mesocycle.map(w => (w.week_number === weekNumber ? finalWeek : w)), lines, fingerprint: dayFingerprint(day) }
}

// ---------------------------------------------------------------------------
// 4. HOW HE FEELS, IN HIS OWN WORDS (the coach's card reads his message, never the model's arguments)
// ---------------------------------------------------------------------------

/**
 * What his message says about today, read by the APP (the courier pattern: no argument the model can fill). Only what he
 * said: an answer he did not give is left out, and readinessVerdict counts it as good. A pain word is never an answer:
 * it goes to the app's one triage (edit-reason.ts), and nothing is offered.
 */
export function readinessFromWords(text: string): { answers: Partial<ReadinessAnswers>; pain: boolean } {
  const t = ` ${text.toLowerCase().replace(/[’']/g, "'")} `
  const answers: Partial<ReadinessAnswers> = {}
  const mild = (word: string) => new RegExp(`\\b(?:a (?:bit|little)|bit|slightly|kinda|kind of|quite|little) (?:\\w+ )?${word}`).test(t)
  const negated = (word: string) => new RegExp(`\\b(?:not|never|isn't|wasn't|aren't|don't|didn't|no longer)(?: \\w+){0,2} ${word}`).test(t)
  // PAIN FIRST: a hurt is triaged, never scored (his 15 Sep ruling, every surface).
  const pain = /\b(?:hurts?|hurting|painful|pain|injur(?:y|ed)|tweak(?:ed)?|twinge|pulled|strain(?:ed)?|sprain(?:ed)?|niggle|sharp)\b/.test(t)
  // SLEEP
  if (/\b(?:slept (?:badly|terribly|awful(?:ly)?|poorly|like (?:crap|rubbish|shit))|(?:bad|rough|terrible|awful|poor|short|broken|sleepless) night|(?:barely|hardly|didn't|did not|couldn't|could not) sleep|no sleep|(?:not much|very little|hardly any) sleep|insomnia|up all night|only (?:got )?(?:\d|two|three|four|five) hours?)\b/.test(t)) answers.sleep = 'poor'
  else if (/\b(?:slept (?:ok|okay|alright|so-so)|not (?:great|the best) sleep)\b/.test(t)) answers.sleep = 'ok'
  else if (/\b(?:slept (?:well|great|really well|like a (?:log|baby)|fine)|(?:good|great) (?:night'?s? )?sleep)\b/.test(t)) answers.sleep = 'good'
  // SORENESS (before energy: "legs are wrecked" is sore legs, not low energy)
  const SORE_PART = '(?:legs?|quads|hamstrings|hammies|glutes|back|arms|chest|shoulders|calves|body|everything)'
  if (new RegExp(`\\b${SORE_PART} (?:are |is |feel |feels |are still |still )?(?:wrecked|destroyed|killing me|battered|in bits|fried|ruined|so sore|really sore|very sore)\\b`).test(t)
    || /\b(?:really|very|so|super|properly) sore\b|\bdoms\b|\bcan(?:'t| not|not) (?:walk|move)\b/.test(t)) answers.soreness = 'very'
  else if (/\bsore\b|\bstiff\b|\baching\b|\bachy\b/.test(t) && !negated('sore')) answers.soreness = 'some'
  // ENERGY
  const LOW = '(?:knackered|exhausted|shattered|wiped(?: out)?|drained|run ?down|no energy|low energy|fatigued|sluggish|burn(?:ed|t) out|dead on my feet|wrecked|tired|flat|zero energy)'
  const lowMatch = new RegExp(`\\b${LOW}\\b`).exec(t)
  if (lowMatch && !negated(lowMatch[0].split(' ')[0]) && !(lowMatch[0] === 'wrecked' && answers.soreness === 'very')) {
    answers.energy = mild(lowMatch[0].split(' ')[0]) ? 'ok' : 'low'
  } else if (/\b(?:feel(?:ing)? (?:great|good|fresh|strong|full of beans)|lots of energy|loads of energy|energi[sz]ed|raring to go)\b/.test(t)) answers.energy = 'good'
  // STRESS
  const stressMatch = /\b(?:stressed(?: out)?|stressful|so much stress|under (?:a lot of )?pressure|anxious|overwhelmed|hectic|mad week|crazy week|manic)\b/.exec(t)
  if (stressMatch && !negated(stressMatch[0].split(' ')[0])) answers.stress = mild(stressMatch[0].split(' ')[0]) ? 'some' : 'high'
  return { answers, pain }
}

// ---------------------------------------------------------------------------
// 5. WHAT THE COACH IS TOLD: readiness-record.ts (no heavy imports, so App can say it without loading this module).
// ---------------------------------------------------------------------------
export { readinessCoachLine, type ReadinessOutcome, type ReadinessRecord } from './readiness-record'
