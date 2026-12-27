// ---------------------------------------------------------------------------
// HIS CONDITIONING WEEK, WORKED OUT BY THE APP (the lead's CSCS ruling, 5 Dec 2026).
//
// His live report: asked "What would you add to my training to improve my muay thai cardio and on which days?", the
// coach put 4-5 rounds of hard work on the Assault Bike the day after a sparring night, said "flush fatigue" and
// "grappling scrambles", gave no easy base, no single round count (so no Start button) and no offer. A prompt rule for
// exactly this (3 Dec) had already failed once. THE LEAD'S RULING: for a sport-conditioning question the APP computes
// the week and the coach only explains it.
//
//   - His hard sport sessions, by day, from what he told the app (never invented); days unknown, "your classes", asked
//     once.
//   - EASY BASE sessions, the count from the cardio-days bands (two with up to three hard sessions a week, one with four
//     or more), 30-45 minutes at talk-test pace, on a free day that is not the day before a class or a heavy-legs day,
//     preferring one after upper-body lifting or a rest day. Modality from his kit.
//   - AT MOST ONE HARD session a week, only with 0-1 hard classes (80/20: with two or more, his classes are the hard
//     20%). One round count; never the day before a class or heavy legs, never a third hard day in a row. A health
//     condition caps it at effort 7 in words, never all-out. Mine (CSCS): none for a beginner or low recovery either
//     (cardio-days.ts already gives them at most one interval day), and the sessions go on FREE days only, because the
//     plan's session route puts a session on a day with no lifting (pending-action-executor.ts, executeCardioSession).
//   - Each session carries its one-line reason.
// ---------------------------------------------------------------------------
import { gpHoldSay } from './gp-hold'
import { HARD_DAYS_A_WEEK, hardSportDays, isHardPlanDay, isHeavyLegDay } from '@/lib/hard-days'
import type { MesocycleWeek, UserProfile } from '@/lib/types'
import { activityCountsAsLoad } from '@/lib/concurrent-activity'
import { cardioDaysForSport } from '@/lib/cardio-days-advice'
import { easyCardioOnly, healthCautionApplies } from '@/lib/health-conditions'
import { equipmentTierFor } from '@/lib/kit-list'
import { CONDITIONING_BUTTONS, conditioningAddLabel } from '@/lib/sport-conditioning-ask'

const WEEK_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
export type DayKind = 'legs' | 'upper' | 'rest' | 'cardio'
/** `hard`: the plan's own hard-day reading of the day (hard-days.ts isHardPlanDay), never a guess from its words. */
export interface WeekDayShape { day: string; kind: DayKind; hard?: boolean }

/** The plan week as the conditioning week needs it: which days lift legs, lift upper body, already carry cardio, or are
 *  free, and WHICH ARE HARD, read through hard-days.ts (B5e, the lead's review F6: one definition with the plan; a
 *  regex on the day's words called an upper day with Hanging Leg Raises "legs", missed a cardio day at RPE 8 and
 *  post-lift conditioning, and counted a deload's legs). */
export function weekShapeFrom(week: Pick<MesocycleWeek, 'days'> & { is_deload?: boolean } | null | undefined): WeekDayShape[] {
  return WEEK_DAYS.map(day => {
    const row = week?.days.find(d => d.day.toLowerCase() === day.toLowerCase())
    if (!row) return { day, kind: 'rest', hard: false }
    const hard = isHardPlanDay(row, !!week?.is_deload)
    if (row.exercises.length === 0) return { day, kind: row.plannedActivity ? 'cardio' : 'rest', hard }
    return { day, kind: isHeavyLegDay(row) ? 'legs' : 'upper', hard }
  })
}

export interface ConditioningSession { day: string; kind: 'easy' | 'hard'; activity: string; minutes: number; targetRpe: number; rounds: { rounds: number; workSeconds: number; restSeconds: number } | null; line: string; reason: string }
export interface ConditioningWeek {
  sport: string
  /** Hard sport sessions a week, from the days he gave. */
  hardSessions: number
  classDays: string[]
  /** He has a sport whose days the app does not know: it asks, once, and places nothing. */
  daysUnknown: boolean
  easyWanted: number
  sessions: ConditioningSession[]
  /** Why no hard session (two or more classes, a beginner or low recovery), or null when one is placed. */
  noHardBecause: string | null
  capped: boolean
}

type P = Pick<UserProfile, 'concurrent_activities' | 'training_experience' | 'recovery_capacity' | 'health_conditions' | 'equipment_access'> & Partial<UserProfile>

const COMBAT = /\b(muay ?thai|thai boxing|kick ?boxing|boxing|mma|bjj|jiu|judo|wrestling|karate|taekwondo)\b/i
const idx = (d: string) => WEEK_DAYS.findIndex(w => w.toLowerCase() === d.toLowerCase())
const at = (i: number) => WEEK_DAYS[((i % 7) + 7) % 7]
const join = (xs: string[]) => xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`

function easyModality(p: P): string {
  const tier = equipmentTierFor(p as never) ?? p.equipment_access ?? 'full_gym'
  return tier === 'full_gym' ? 'on the bike or rower' : 'as a jog or brisk walk'
}

export function conditioningWeekFor(profile: P, shape: WeekDayShape[], sportSaid?: string | null): ConditioningWeek {
  const load = (profile.concurrent_activities ?? []).filter(activityCountsAsLoad)
  const named = (profile.concurrent_activities ?? []).find(a => a.name?.trim())
  const sport = load[0]?.name ?? named?.name ?? sportSaid ?? 'your classes'
  // His hard sport days: hard-days.ts's own reading (the plan's), in weekday order.
  const classDays = [...hardSportDays(profile.concurrent_activities)].sort((a, b) => a - b).map(i => WEEK_DAYS[i] as string)
  const hardSessions = classDays.length
  const daysUnknown = classDays.length === 0
  const easyWanted = cardioDaysForSport(hardSessions)
  const cautious = profile.training_experience === 'beginner' || profile.recovery_capacity === 'low'
  // A health list not read is cautious, as a condition is (the lead's third review): RPE 7, never all-out.
  const health = healthCautionApplies(profile)
  const kind = new Map(shape.map(s => [s.day, s.kind]))
  const isClass = (d: string) => classDays.includes(d)
  const hardOf = new Map(shape.map(s => [s.day, s.hard ?? s.kind === 'legs']))
  const hardDay = (d: string) => isClass(d) || !!hardOf.get(d)
  // A free day: no lifting, no cardio already, no class; and the next day is neither a class nor heavy legs.
  const free = WEEK_DAYS.filter(d => kind.get(d) === 'rest' && !isClass(d) && !hardDay(at(idx(d) + 1)))
  // Prefer a day after upper-body lifting or a rest day (never right after a hard day when another day will do).
  const ranked = [...free].sort((a, b) => Number(hardDay(at(idx(a) - 1))) - Number(hardDay(at(idx(b) - 1))) || idx(a) - idx(b))
  const sessions: ConditioningSession[] = []
  if (!daysUnknown) {
    let noHardBecause: string | null = hardSessions >= 2 ? `your ${hardSessions} ${sport} sessions are the hard part of the week` : cautious ? 'easy work builds the base first while you are new to this or recovering slowly' : easyCardioOnly(profile) ? 'a few steady weeks come first, then the harder rounds' : null
    // THE EASY BASE FIRST (80/20): it takes the best free days; a hard session only gets a day that is left.
    const easyDays = ranked
    // Spread: never two easy days back to back when another free day will do.
    const picked: string[] = []
    easyDays.forEach((d, i) => {
      if (picked.length >= easyWanted) return
      const left = easyDays.length - i - 1
      if (picked.some(p => Math.abs(idx(p) - idx(d)) === 1 || Math.abs(idx(p) - idx(d)) === 6) && left >= easyWanted - picked.length) return
      picked.push(d)
    })
    if (noHardBecause === null) {
      // ONE hard session, NEVER NEXT TO A HARD DAY and never a fourth hard day (B5, 12 Dec 2026, the rulebook's C6 his 11
      // Dec approval brought in, one rule with the plan's hard-days.ts: it had only refused a third hard day in a row, so
      // the session could sit the day after a class). The next day is already clear (`free`).
      const hardInWeek = WEEK_DAYS.filter(hardDay).length
      const hd = hardInWeek >= HARD_DAYS_A_WEEK ? undefined : ranked.filter(d => !picked.includes(d)).find(d => !hardDay(at(idx(d) - 1)))
      if (hd) {
        const combat = COMBAT.test(sport)
        const rounds = combat ? { rounds: 5, workSeconds: 180, restSeconds: 60 } : { rounds: 6, workSeconds: 120, restSeconds: 60 }
        const rpe = health ? 7 : 8
        const where = equipmentTierFor(profile as never) === 'full_gym' || (profile.equipment_access ?? 'full_gym') === 'full_gym' ? 'on the bike or rower' : combat ? 'on the bag or shadowboxing' : 'running'
        sessions.push({
          day: hd, kind: 'hard', activity: 'Conditioning rounds', minutes: Math.round(rounds.rounds * (rounds.workSeconds + rounds.restSeconds) / 60) + 10, targetRpe: rpe, rounds,
          line: `${rounds.rounds} rounds of ${rounds.workSeconds / 60} min hard, ${rounds.restSeconds / 60} min easy ${where}, ${health ? 'hard but controlled, about 7 out of 10, never all-out' : 'about 8 out of 10'}`,
          reason: `builds the repeat, hard round after hard round${combat ? ' like a fight' : ''}`,
        })
      } else noHardBecause = 'your week has no free day for it that is not next to a hard one'
    }
    for (const d of picked.sort((a, b) => idx(a) - idx(b))) {
      sessions.push({ day: d, kind: 'easy', activity: 'Easy aerobic base', minutes: 40, targetRpe: 4, rounds: null,
        line: `30-45 min easy ${easyModality(profile)}, at a pace you could talk through`,
        reason: `the base that speeds your recovery between ${COMBAT.test(sport) ? 'rounds' : 'efforts'}` })
    }
    sessions.sort((a, b) => idx(a.day) - idx(b.day))
    return { sport, hardSessions, classDays, daysUnknown, easyWanted, sessions, noHardBecause, capped: picked.length < easyWanted }
  }
  return { sport, hardSessions, classDays, daysUnknown, easyWanted, sessions, noHardBecause: null, capped: false }
}

const quick = (chips: string[]) => `\n[QUICK_REPLIES: ${chips.map(c => `"${c}"`).join(' | ')}]`

/**
 * THE TURN: at most four short lines from the computed week, naming his real days, then the offer with its buttons. A
 * sport with unknown days is asked about, once, with nothing placed.
 */
export function conditioningTurn(profile: P, shape: WeekDayShape[], sportSaid?: string | null): string {
  const waiting = gpHoldSay(profile)
  if (waiting) return waiting
  const w = conditioningWeekFor(profile, shape, sportSaid)
  if (w.daysUnknown) return `${w.sport === 'your classes' ? 'Your classes are' : `Your ${w.sport} is`} your hard conditioning, so what you add around it is mostly easy base work. Which days do you train it? Then I can put the rest of the week around them.`
  const easy = w.sessions.filter(s => s.kind === 'easy')
  const hard = w.sessions.find(s => s.kind === 'hard')
  const lines: string[] = []
  lines.push(`Your ${w.sport} on ${join(w.classDays)} is already your hard conditioning${w.noHardBecause && w.hardSessions >= 2 ? ', so nothing hard gets added' : ''}; the gap is an easy aerobic base.`)
  if (easy.length > 0) lines.push(`Easy: ${join(easy.map(s => s.day))}, ${easy[0].line}. It's ${easy[0].reason}${w.capped ? `; your week has ${easy.length === 1 ? 'one free day' : `${easy.length} free days`} away from your classes and leg days` : ''}.`)
  else lines.push('Your week has no free day away from your classes and leg days, so the easy base would have to replace a session; tell me if you want that.')
  // The hard line holds its one round count (the app's Start button reads it) and its reason, so the answer stays at
  // four lines with a fat-loss line in front.
  if (hard) lines.push(`Hard, ${hard.day}: ${hard.line}. It ${hard.reason}, and it never goes the day before a class or heavy legs.`)
  if (w.sessions.length === 0) return lines.join('\n\n')
  return `${lines.join('\n\n')}\n\nWant me to add ${w.sessions.length === 1 ? 'it' : 'these'} to your plan?${quick([conditioningAddLabel(w.sessions.length), CONDITIONING_BUTTONS.week, CONDITIONING_BUTTONS.no])}`
}

/** "Show me the full week": day by day from the same facts, short lines, no tables, no heart-rate numbers. */
export function conditioningFullWeek(profile: P, shape: WeekDayShape[], sportSaid?: string | null): string {
  const waiting = gpHoldSay(profile)
  if (waiting) return waiting
  const w = conditioningWeekFor(profile, shape, sportSaid)
  const kind = new Map(shape.map(s => [s.day, s.kind]))
  const day = (d: string) => {
    const s = w.sessions.find(x => x.day === d)
    if (s) return `${d}: ${s.kind === 'hard' ? `hard rounds, ${s.line}` : s.line}.`
    if (w.classDays.includes(d)) return `${d}: ${w.sport} (your hard session).`
    const k = kind.get(d)
    return `${d}: ${k === 'legs' ? 'lifting, legs' : k === 'upper' ? 'lifting, upper body' : k === 'cardio' ? 'the cardio already on your plan' : 'rest'}.`
  }
  const guard = [
    'Keep the easy days truly easy: if you could not chat, slow down.',
    w.sessions.some(s => s.kind === 'hard') ? 'If you are wrecked before a class, drop the hard rounds first and keep the easy days.' : `${w.noHardBecause ? `No extra hard session: ${w.noHardBecause}.` : ''}`,
  ].filter(Boolean)
  const offer = w.sessions.length > 0 ? `\n\nWant me to add ${w.sessions.length === 1 ? 'it' : 'these'} to your plan?${quick([conditioningAddLabel(w.sessions.length), CONDITIONING_BUTTONS.no])}` : ''
  return `${WEEK_DAYS.map(day).join('\n\n')}\n\n${guard.join(' ')}${offer}`
}

/** One line for the coach's context, so whatever it says about his conditioning uses the app's days and numbers. */
export function conditioningContextLine(profile: P, shape: WeekDayShape[]): string {
  const waiting = gpHoldSay(profile)
  if (waiting) return ''
  const w = conditioningWeekFor(profile, shape)
  if (w.daysUnknown) return ''
  return `The app's conditioning week for them: ${w.sport} on ${join(w.classDays)} is the hard work; ${w.sessions.map(s => `${s.day} ${s.kind} (${s.line})`).join('; ') || 'no free day to add to'}${w.noHardBecause ? `; no extra hard session because ${w.noHardBecause}` : ''}.`
}
