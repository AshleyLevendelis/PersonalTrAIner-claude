// THE BLUEPRINT WEEKS AS THE APP'S OWN DAYS (docs/plans/session-blueprints/build-plan.md, entry points A and B). exercise-plan.ts asks
// this file for the exercises, sets, reps, rest, effort, warm-up drills and cardio of a week, and does everything about weights itself.
// Nothing here repairs a week: if one is wrong, the sheet (session-blueprints.ts) or the resolver (blueprint-week.ts) is.
import type { Exercise, UserProfile, WorkoutDay } from './types'
import type { TrainingPhase } from './periodization'
import { getExerciseEntry } from './exercise-db'
import { mapTier, OPTIONAL_CARDIO_FOCUS, PLANNED_CARDIO_FOCUS } from './exercise-plan'
import { blueprintBlocks, RAMP_SET_SECONDS, unitsOf, type BlueprintCardio, type BlueprintDay, type BlueprintRow, type BlueprintWeek } from './blueprint-week'
import { BLOCK_PHASES, BODY_MOVES, LAST_SET, LEAD_IN, LIGHT_WEEK, WEEK_IN_HAND } from './session-blueprints'
import { resolveLoadFields, primerPrescription, type RampBlock, type WarmupBlock, type WarmupItem } from './warmup'
import { getEquipmentFloorKg, loadingMode, prescribeLoad } from './load-prescription'
import { healthCautionApplies, isPregnant } from './health-conditions'
import { PELVIC_FLOOR_WARMUP_ITEM } from './pregnancy-rules'
import { equipmentTierFor } from './kit-list'
import { knownLevelOf } from './training-level'
import { dayIndex } from './hard-days'
import { estimateRequiredDaySeconds, getSessionMinimumSeconds } from './session-duration'

const isPrimer = (r: { name: string }) => getExerciseEntry(r.name)?.mechanics_tier === 'primer'

/** "2-3" left is RPE 7-8. Weeks 1 and 2 of a block sit a little under the written effort, and a ceiling (health, late pregnancy) holds. */
export function effortLabel(r: BlueprintRow, weekInBlock: number, ceiling = 10): string {
  const left = /^(\d)(?:-(\d))?/.exec(r.effort)
  if (/^fast/.test(r.effort)) return 'Fast: stop when it slows'
  if (isPrimer(r)) return r.slot === 'BALANCE' ? 'Steady, not a struggle' : 'Light and controlled'
  if (!left) return `RPE ${Math.min(7, ceiling)}: ${r.effort}`
  const inHand = WEEK_IN_HAND[Math.min(weekInBlock, 3) - 1], top = Math.min(ceiling, 10 - Number(left[1])), low = Math.min(top, 10 - Number(left[2] ?? left[1]))
  const from = Math.floor(low - inHand), to = Math.ceil(top - inHand)
  return `RPE ${from === to ? to : `${from}-${to}`}${r.effort === LAST_SET && to < ceiling ? `, last set ${to + 1}` : ''}`
}

/** The fourth week's sets. */
export const lightSets = (r: BlueprintRow): number =>
  isPrimer(r) ? r.sets : Math.min(r.sets, Math.max(r.tier === 3 ? LIGHT_WEEK.leastSmall : LIGHT_WEEK.least, Math.round(r.sets * LIGHT_WEEK.share)))

function exerciseOf(r: BlueprintRow, profile: UserProfile): Exercise {
  const entry = getExerciseEntry(r.name)!, primer = entry.mechanics_tier === 'primer', intensity = effortLabel(r, 1)
  const load = primer ? primerPrescription(entry, profile, r.sets) : prescribeLoad(entry, profile, { targetRpeLabel: intensity, isFirstBlock: true, sets: r.sets, repRangeLabel: unitsOf(r) })
  const tier = mapTier(entry.mechanics_tier)
  return {
    id: entry.id, name: r.name, slot: r.slot, sets: r.sets, reps: unitsOf(r), rest: `${r.rest}s`, substitution: r.next ?? '', intensity, prescription_type: entry.prescription_type, tier,
    ...(r.pair ? { superset_label: r.pair } : {}), ...(r.tier === 1 && tier !== 'tier_1_primary' ? { in_main_place: true as const } : {}),
    load_guidance: primer ? 'Crisp and controlled. This gets you ready for the work; it is not a working set.' : load.basis, ...resolveLoadFields(entry, primer, load),
  }
}

const PURPOSE = { pulse: 'Raise core temperature and blood flow before loading anything', drill: 'Gets the joints ready for today\'s lifts' }
function drillsOf(d: BlueprintDay): Pick<WarmupBlock, 'general' | 'mobility'> {
  const items = d.warmup.items.map((text, i): WarmupItem => {
    const pulse = /^(\d+) min easy (.+)$/.exec(text), drill = /^(.+) x (.+)$/.exec(text)
    return i === 0 && pulse ? { name: pulse[2], prescription: `${pulse[1]} min, easy`, purpose: PURPOSE.pulse, duration_seconds: Number(pulse[1]) * 60 }
      : { name: drill?.[1] ?? text, prescription: drill ? (/^\d+$/.test(drill[2]) ? `${drill[2]} reps` : drill[2]) : '', purpose: PURPOSE.drill, duration_seconds: 40 }
  })
  return { general: items.slice(0, 1), mobility: items.slice(1) }
}

/** Rounds are written the way the round timer reads them. */
function activityOf(c: Partial<BlueprintCardio>): string {
  const r = c.rounds
  return r ? `${c.activity} — ${r.rounds} rounds of ${r.work}s ${(c.effort ?? 0) >= 8 ? 'hard' : 'strong'} / ${r.rest}s easy`
    : (c.effort ?? 0) <= 5 ? `${c.activity} — conversational pace: you can talk in full sentences` : `${c.activity} — brisk and steady`
}

function daysOf(w: BlueprintWeek, profile: UserProfile, cardioDays: ReadonlySet<string>): WorkoutDay[] {
  const sentence = (t: string) => (/[.!]$/.test(t) ? t : `${t}.`)
  const days: WorkoutDay[] = w.days.map(d => ({
    day: d.day, focus: d.title, day_type: d.type, sheet_block: w.block, is_scheduled: true, exercises: d.rows.map(r => exerciseOf(r, profile)),
    warmup: { ...drillsOf(d), ramp_ups: [], total_seconds: 0, coach_note: '' },
    ...(d.timeNote ? { block_size_note: d.timeNote } : {}),
    ...(d.cardio ? { conditioning_note: `${d.cardio.text} (${d.cardio.minutes} min)`, recommendedCardio: { activity: activityOf(d.cardio), duration: d.cardio.minutes, targetRpe: d.cardio.effort, timing: 'post_session' as const, reason: sentence(d.cardio.text) } } : {}),
  }))
  for (const c of w.cardio) {
    if (c.minutes == null || c.effort == null) continue
    const activity = activityOf(c)
    for (const day of c.days) {
      // (His own cardio days are written by cardio-days.ts, every week, after this.)
      if (cardioDays.has(day)) continue
      const at = days.find(d => d.day === day)
      if (c.on === 'own day') days.push({ day, focus: c.activity!, day_type: 'Goal Cardio', is_scheduled: true, exercises: [], plannedActivity: { activity: c.activity!, duration: c.minutes, targetRpe: c.effort, reason: c.text, ...(c.rounds ? { rounds: { rounds: c.rounds.rounds, workSeconds: c.rounds.work, restSeconds: c.rounds.rest } } : {}) } })
      else if (c.on === 'rest day') days.push({ day, focus: c.inPlan ? PLANNED_CARDIO_FOCUS : OPTIONAL_CARDIO_FOCUS, exercises: [], conditioning_note: `${activity} (~${c.minutes} min)`, recommendedCardio: { activity, duration: c.minutes, targetRpe: c.effort, timing: 'rest_day', reason: c.text, ...(c.inPlan ? { in_plan: true } : {}) } })
      else if (at && !at.recommendedCardio) Object.assign(at, { conditioning_note: `Independent session: ${activity} (${c.minutes} min)`, recommendedCardio: { activity, duration: c.minutes, targetRpe: c.effort, timing: 'independent_session', reason: c.text } })
    }
  }
  return days.sort((a, b) => dayIndex(a.day) - dayIndex(b.day))
}

export interface BlueprintPlan {
  phases: TrainingPhase[]
  /** The block's days (0 = the first), a fresh copy. */
  block(i: number): WorkoutDay[]
  /** The row behind an exercise of that block. */
  row(i: number, day: string, name: string): BlueprintRow | undefined
  /** The day's own drills round the engine's build-up sets, which are kept for the lead and, from 45 minutes, one set for the next lift of a new pattern. */
  warmup(i: number, day: WorkoutDay, profile: UserProfile): WorkoutDay
}

/** The plan for this person, or null where the sheet does not write their week (the old generator keeps it). */
export function blueprintPlanFor(whose: UserProfile, exclusions: string[] = [], lateBlocks?: readonly boolean[], cardioDays: ReadonlySet<string> = new Set()): BlueprintPlan | null {
  const profile: UserProfile = { ...whose, sheet_prices: true }, weeks = blueprintBlocks(profile, { exclusions, lateBlocks })
  if (!Array.isArray(weeks)) return null
  const level = knownLevelOf(profile) ?? 'beginner', older = (profile.age ?? 0) >= 60
  const kind = level === 'beginner' || (older && level === 'novice') ? 'learner' : profile.fitness_goal === 'conditioning' || profile.fitness_goal === 'functional' ? (level === 'novice' ? 'novice' : profile.fitness_goal) : level === 'novice' ? 'novice' : 'muscle'
  // (No block is called strength for somebody who cannot add load, or whom a health tick holds back.)
  const held = equipmentTierFor(profile) === 'bodyweight' || healthCautionApplies(profile)
  // (Strength is a block whose lead is done for sixes or fewer.)
  const heavy = (i: number) => weeks[i].days.some(d => d.rows.some(r => r.tier === 1 && Number(/(\d+)\D*$/.exec(unitsOf(r))?.[1]) <= 6))
  const made = new Map<number, WorkoutDay[]>()
  return {
    phases: BLOCK_PHASES[kind].map((p, i) => (held && (p === 'strength' || p === 'consolidation') ? 'hypertrophy' : p === 'strength' && !heavy(i) ? 'consolidation' : p)),
    block: i => { if (!made.has(i)) made.set(i, daysOf(weeks[i], profile, cardioDays)); return structuredClone(made.get(i)!) },
    row: (i, day, name) => weeks[i].days.find(d => d.day === day)?.rows.find(r => r.name === name),
    warmup: (i, day, who) => {
      const d = weeks[i].days.find(x => x.day === day.day)
      if (!d || !day.warmup || day.exercises.length === 0) return day
      // (The day's own drills, and while pregnant the pelvic floor work the owner asked for in every training day's warm-up.)
      const own = drillsOf(d), mobility = isPregnant(who) ? [...own.mobility, { ...PELVIC_FLOOR_WARMUP_ITEM }] : own.mobility
      const made = withLeadIns({ ...day, warmup: { ...day.warmup, ...own, mobility } }, d.rows, who)
      // (The app's clock counts reps a little faster than the sheet's: a day it finds short says so, in a loading week.)
      const short = !made.block_size_note && !made.exercises.some(e => /deload/.test(e.intensity ?? '')) && estimateRequiredDaySeconds(made) < getSessionMinimumSeconds(who.session_duration_preference)
      return short ? { ...made, block_size_note: 'Shorter than the time asked for: the work is done, and nothing is put in to fill the rest.' } : made
    },
  }
}

/** A build-up set is at least the bar (or the lightest pair); under that it is the empty bar, once. (The engine gives small work and carries none.) */
export function withLeadIns(day: WorkoutDay, rows: readonly Pick<BlueprintRow, 'name' | 'tier'>[], profile: UserProfile): WorkoutDay {
  const lead = rows.find(r => r.tier === 1)?.name, short = (day.warmup?.ramp_ups.length ?? 0) > 1 && /^(20-30|30-45)$/.test(profile.session_duration_preference)
  let extra = 0
  // (Every day's first lift is built up to, whatever the engine's own rule says of it: a hip thrust, a pair of dumbbells, a pull-up with a belt on.)
  const given = day.warmup?.ramp_ups ?? [], first = day.exercises.find(e => e.name === lead)
  // A pull-up is built up to with a few of their own, never with a bar: three where the work is fives or fewer, or with nothing added.
  const belt = !!first?.suggested_added_load_kg, own = !!first && first.suggested_assistance_kg == null && (belt || BODY_MOVES[first.name]?.lift === 'pull'), few = !belt || Number(first!.reps.split('-').pop()) <= 6 ? 3 : 5
  const built: RampBlock[] = first && (own || (!given.some(r => r.exercise === lead) && first.suggested_load_kg != null))
    ? [{ exercise: first.name, abbreviated: false, sets: own ? [{ set_number: 1, load_percent: 0, reps: few, note: 'Your own weight, nothing added' }] : LEAD_IN.map((s, i) => ({ set_number: i + 1, ...s, note: `${s.load_percent}% of today's working weight` })) }, ...given.filter(r => r.exercise !== lead)] : given
  const ramp_ups = built.flatMap(block => {
    if (own && block.exercise === lead) return [block]
    const ex = day.exercises.find(e => e.name === block.exercise), entry = getExerciseEntry(block.exercise), row = rows.find(r => r.name === block.exercise)
    const kg = ex?.suggested_load_kg
    if (!ex || !entry || !row || kg == null) return []
    const isLead = block.exercise === lead
    if (!isLead && (short || ++extra > 2)) return []
    const floor = getEquipmentFloorKg(entry), bar = loadingMode(entry) === 'barbell' || loadingMode(entry) === 'ez_bar'
    const real = block.sets.filter(s => s.load_percent > 0 && (s.load_percent * kg) / 100 >= floor - 0.01 && s.load_percent < 100)
    // (A light pair or a light bell is its own warm-up: nothing first under 10 kg, one set under 20.)
    const held = loadingMode(entry) === 'dumbbell' || loadingMode(entry) === 'single_implement'
    let sets = held && kg < 10 ? [] : isLead && !(held && kg < 20) ? real : real.slice(-1)
    if (sets.length === 0 && bar && kg > floor) sets = [{ ...block.sets[0], load_percent: 0, reps: 8, note: 'Empty bar: the movement, not the weight' }]
    return sets.length ? [{ ...block, sets: sets.map((s, k) => ({ ...s, set_number: k + 1 })) }] : []
  })
  const general = day.warmup!.general, mobility = day.warmup!.mobility
  const by = new Map(ramp_ups.map(r => [r.exercise, r]))
  const total_seconds = [...general, ...mobility].reduce((n, x) => n + x.duration_seconds, 0) + ramp_ups.reduce((n, r) => n + r.sets.length * RAMP_SET_SECONDS, 0)
  return {
    ...day, exercises: day.exercises.map(e => ({ ...e, ramp_up: by.get(e.name) })),
    warmup: { general, mobility, ramp_ups, total_seconds, coach_note: ramp_ups.length ? `Build up on ${ramp_ups.map(r => r.exercise).join(', then ')} before the working sets: these do not count as work.` : 'No build-up sets needed today. Take the drills slowly.' },
  }
}
