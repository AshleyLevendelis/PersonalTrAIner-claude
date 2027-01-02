import type { Exercise, UserProfile, WorkoutDay } from './types'
import { isRunDay, runningGoalOf, runningGoalLabel } from './running'
import { isCardioDay, cardioDaysRequested } from './cardio-days'
import { OPTIONAL_CARDIO_FOCUS } from './exercise-plan'

// ---------------------------------------------------------------------------
// "WHY IS THIS CARDIO IN MY PLAN?" IS ANSWERED FROM THE APP'S OWN FACTS (his question to the coach, 5 Dec 2026: "Why
// is zone 2 aerobic walk in my plan?" got "it's in there on your recovery days to ... pump blood and nutrients into
// your muscles to clear fatigue", which was not the app's reason and not accurate physiology).
//
// The lead's CSCS ruling, 5 Dec 2026: the coach gives the plan's REAL reason, one accurate line on what the work
// builds, a tie-in to his other sport when he has one, and the talk test, never a heart-rate number. This file is the
// first half: the reason, read from facts the plan already holds, first match wins:
//   a run on a running plan -> a cardio day he asked for -> the starter walking plan (its own recorded reason) ->
//   an older beginner's optional walk (its own recorded reason) -> the goal's weekly conditioning, plus where it sits
//   (a rest day and optional, after the lifting, its own session, the day's whole purpose).
// `cardio` says whether it is EASY aerobic work (talk in full sentences) or HARD (intervals): the coach's line on what
// it builds, and the talk-test wording, follow it (chat-gemini/why-in-plan-answer.ts).
// ---------------------------------------------------------------------------

export type CardioKind = 'easy' | 'hard'
export interface CardioWhy { name: string; reason: string | null; specific: boolean; cardio: CardioKind }

type Who = Pick<UserProfile, 'fitness_goal' | 'running_goal' | 'cardio_days_per_week'> & { starting_out?: boolean }

/**
 * HARD OR EASY, BY THE EFFORT THE PLAN SETS (the lead's review, 5 Dec 2026): an effort of 7 or more is hard, 6 or under
 * easy, whatever the name says (the functional "Light Conditioning Circuit" has rounds and is effort 5). Only with no
 * effort target do rounds or an interval word decide.
 */
export function cardioKindOf(activity: string, targetRpe?: number | null, rounds?: unknown): CardioKind {
  if (typeof targetRpe === 'number' && Number.isFinite(targetRpe)) return targetRpe >= 7 ? 'hard' : 'easy'
  if (rounds) return 'hard'
  if (/\b(?:intervals?|hiit|rounds?|sprints?|max effort|all[- ]out|tempo|circuit|tabata)\b/i.test(activity)) return 'hard'
  return 'easy'
}

/**
 * The session's name as he would say it, with no heart-rate figure in it: some plan names carry "~60-70% max HR" or
 * "120-140 BPM", and the coach is never to quote a heart-rate number (the lead's ruling). The part before " — " is the
 * name; a bracket holding a number is dropped.
 */
export function cardioLabel(activity: string): string {
  const head = activity.split(/\s+[—–]\s+/)[0]
  return head.replace(/\s*\([^)]*\d[^)]*\)/g, '').replace(/\s+/g, ' ').trim() || activity.trim()
}

/** Why the goal holds conditioning at all, in his terms. Numbers: the goal policies' weekly conditioning. */
export function goalConditioningReason(goal: UserProfile['fitness_goal'] | null | undefined): string {
  switch (goal) {
    case 'fat_loss': return 'Your goal is fat loss, so your plan holds conditioning alongside the lifting each week: it adds to what you burn while the lifting keeps your muscle.'
    case 'conditioning': return 'Your goal is conditioning, so aerobic work is the backbone of your plan.'
    case 'hypertrophy': return 'Your goal is muscle, so your plan keeps conditioning to about one session a week, for heart and fitness, without eating into recovery.'
    case 'functional': return 'Your goal is all-round fitness, so your plan keeps some conditioning in the week alongside the strength work.'
    default: return 'Your plan keeps some conditioning in the week alongside the strength work.'
  }
}

function placeOf(day: Pick<WorkoutDay, 'focus'>, timing: string | null): string {
  if (day.focus === OPTIONAL_CARDIO_FOCUS || timing === 'rest_day') return 'It sits on a rest day and is optional: skip it and nothing is missed.'
  if (day.focus === 'Conditioning & Core') return 'This day is your conditioning day.'
  if (timing === 'independent_session') return 'It is a separate session, so your lifting session stays inside its time.'
  if (timing === 'post_session') return 'It goes after the lifting, so it never takes anything from it.'
  return ''
}

/** The OLDER BEGINNER's optional walk carries its own reason (exercise-plan.ts): kept as written. */
const OWN_REASON_WALK = /^An easy walk on a rest day: optional/

/** Every cardio session on this day with the app's reason for it. A mobility filler is not cardio and is left out. */
export function whyCardioInPlan(day: WorkoutDay, profile: Who | null | undefined, week?: readonly WorkoutDay[]): CardioWhy[] {
  const out: CardioWhy[] = []
  const goal = runningGoalOf(profile as Pick<UserProfile, 'running_goal'>)
  const pa = day.plannedActivity
  if (pa) {
    const cardio = cardioKindOf(pa.activity, pa.targetRpe, pa.rounds)
    const name = cardioLabel(pa.activity)
    if (goal && isRunDay(day)) {
      out.push({ name, cardio, specific: true, reason: `Part of your running plan, building you towards ${runningGoalLabel(goal)}.` })
    } else if (isCardioDay(day)) {
      // TRUE TO THE WEEK HE HAS (the lead's review): "the N you asked for" only when he asked for N and the week holds N;
      // a week holding a different number says how many it holds; asked for none (a rebuild not taken), only the plan's
      // own note for the session, else no reason at all. The plan's note (its dose, "never all-out") goes with it.
      const n = cardioDaysRequested(profile as Pick<UserProfile, 'cardio_days_per_week'>)
      const held = (week ?? [day]).filter(d => isCardioDay(d)).length
      const note = pa.reason ? ` ${pa.reason}` : ''
      const plural = (k: number) => `${k} cardio day${k === 1 ? '' : 's'}`
      if (n > 0 && n === held) out.push({ name, cardio, specific: true, reason: `One of the ${plural(n)} a week you asked for; it counts as your plan's conditioning, so it takes a lifting day's place rather than sitting on top.${note}` })
      else if (n > 0) out.push({ name, cardio, specific: true, reason: `One of the ${plural(held)} in your plan; it counts as your plan's conditioning, so it takes a lifting day's place rather than sitting on top.${note}` })
      else out.push({ name, cardio, specific: !!pa.reason, reason: pa.reason ?? null })
    } else if (profile?.starting_out) {
      out.push({ name, cardio, specific: true, reason: `Your plan starts you with walking before anything else.${pa.reason ? ` ${pa.reason}` : ''}` })
    } else {
      // A day the app made into an activity with no reason of its own here (a pathway swap carries one).
      out.push({ name, cardio, specific: !!pa.reason, reason: pa.reason ?? null })
    }
  }
  const rc = day.recommendedCardio
  if (rc && !rc.is_filler) {
    const cardio = cardioKindOf(rc.activity, rc.targetRpe)
    const name = cardioLabel(rc.activity)
    if (rc.reason && OWN_REASON_WALK.test(rc.reason)) out.push({ name, cardio, specific: true, reason: rc.reason })
    else {
      const where = rc.in_plan ? 'It sits on a day off the weights as part of your plan, and easy enough to do any time that day.' : placeOf(day, rc.timing)
      out.push({ name, cardio, specific: true, reason: `${goalConditioningReason(profile?.fitness_goal)}${where ? ` ${where}` : ''}` })
    }
  }
  return out
}

/** A conditioning EXERCISE on a lifting day (an interval bike, a sled push): the goal's reason, and its kind. */
export function whyConditioningExercise(ex: Pick<Exercise, 'name'>, day: Pick<WorkoutDay, 'focus'>, profile: Who | null | undefined): CardioWhy {
  const where = placeOf(day, null)
  return { name: ex.name, cardio: cardioKindOf(ex.name), specific: true, reason: `${goalConditioningReason(profile?.fitness_goal)}${where ? ` ${where}` : ''}` }
}
