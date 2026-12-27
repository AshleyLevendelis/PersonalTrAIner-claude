import { GOAL_TERMS, groupVerb } from './coach-voice'
import type { MesocycleWeek, UserProfile, WorkoutDay, FitnessGoal } from './types'
import type { Tradeoff, TradeoffAlternative, EditScope } from './tradeoff-shape'
import { reasonChipsFor } from './edit-reason'
import { type ExerciseEntry, type MuscleGroup, getExerciseEntry } from './exercise-db'
import { scorePlan, ONE_RULE, DIMENSION_KEYS, type DimensionKey } from './quality-score'
import { weekLedger } from './weekly-volume'
import { warmUpNowAfterWork } from './session-edit'

// ---------------------------------------------------------------------------
// WHAT A CHANGE COSTS YOUR GOAL — the sentence, and how firm to be about it.
//
// Ashley, 14 Sep 2026: "If we just allow users to make any change they want
// without advising them, they will end up with a plan that doesn't help them
// meet their goal." Then, on the one open question in the proposal: "You
// decide what you think is best and then tell me what you decided and why."
//
// THE DECISION, taken by the session on that delegation and recorded in
// CLAUDE.md and docs/how-the-app-talks-about-a-change.md:
//
//   Tier 0  free              — do it, say nothing
//   Tier 1  costs something   — one sentence in the GOAL's own terms, plus
//                               the cheaper route, one tap as now
//   Tier 2  against the goal  — a QUESTION with chips before any card; one
//                               chip is always "do it anyway", so the change
//                               is exactly one tap further away, never blocked
//   Tier 3  unsafe            — refused. NOT THIS MODULE'S JOB and deliberately
//                               so: it already lives in the builders (three
//                               exercises minimum, allergens, dislikes, absurd
//                               portions) and moving it here would give one
//                               rule two homes.
//
// WHY NOT REFUSE MORE. Every reason is Ashley's own: you asked, so you get it;
// a refusal teaches people to stop asking, and the person who stops asking
// stops using the app; and the person knows things the app cannot — the
// machine is broken, the kids are ill.
//
// PURE, AND THAT IS LOAD-BEARING. No I/O, no clock, no model. The sentence a
// person reads is composed HERE from the trial, not written by Gemini, which
// is what lets both surfaces say the same thing and lets the coach exam grade
// it. See `docs/how-the-app-talks-about-a-change.md` §6.
// ---------------------------------------------------------------------------

/** Every in-place edit path that can reach a confirm card. */
export type EditKind =
  | 'swap' | 'remove' | 'add' | 'reorder' | 'ban'
  | 'volume_lighter' | 'volume_heavier' | 'shorten' | 'session_move'


// ---------------------------------------------------------------------------
// MUSCLE GROUPS — exercise-db's, NOT a second copy.
//
// The first version of this file defined its own name->group map, and it was
// wrong to: `muscleGroupsOf` has existed in exercise-db.ts all along, is what
// `weekMuscleBalance` counts with, and already handles the catalogue spelling
// one muscle two ways ('quadriceps' and 'quads', 'biceps brachii' and
// 'biceps'). Two maps would have meant the chest:back balance sentence on a
// card and the per-muscle sentence beside it counting different chests.
//
// Found by a probe crashing inside exercise-add-candidates.ts, which uses the
// same pair for the same purpose. Worth recording, because this file's own
// header argues against a second implementation of the SCORER three screens
// further up, and then shipped one of the muscle map.
// ---------------------------------------------------------------------------

/** How a group is named mid-sentence. Only the naming is local; the grouping is not. */
const GROUP_LABEL: Record<MuscleGroup, string> = {
  chest: 'chest', back: 'back', erectors: 'lower back', shoulders: 'shoulders',
  biceps: 'biceps', triceps: 'triceps', quads: 'quads', hamstrings: 'hamstrings',
  glutes: 'glutes', calves: 'calves', core: 'core',
}

const entryFor = (name: string): ExerciseEntry | undefined => getExerciseEntry(name)

/**
 * Working sets per muscle group across ONE week, on the one ledger (weekly-volume.ts, since 27 Dec 2026): the muscle an exercise
 * trains first counts a set and its helpers half. It used to count a full set for every muscle named, so one edit was
 * said two ways, "from 9 sets to 6" here and "to 3 sets" on the floor sentence beside it. Figures from before are not
 * comparable. A muscle with nothing is left out.
 */
export function weeklySetsByMuscle(week: MesocycleWeek | undefined): Partial<Record<MuscleGroup, number>> {
  return week ? Object.fromEntries(Object.entries(weekLedger(week.days)).filter(([, n]) => n > 0)) : {}
}

/** Two figures as a person says them: whole sets, rounded down, and never the same number for a change that is one. */
export function saidSets(before: number, after: number): { before: number; after: number } {
  const b = Math.floor(before), a = Math.floor(after)
  return b !== a || before === after ? { before: b, after: a } : before > after ? { before: b + 1, after: a } : { before: b, after: a + 1 }
}

/**
 * NO INVENTED TARGET. The first draft of this compared against a literature
 * number — "under the 10 sets that keeps a muscle growing" — and that was the
 * wrong instinct: a material loss is a loss wherever the week stands. (The
 * week's floor of four has its own sentence, session-balance-cost.ts.)
 *
 * The honest comparison is the person's OWN plan. It was built to deliver a
 * certain amount of work for each muscle this week; an edit that takes a third
 * of that away is a real cost whatever the absolute number happens to be, and
 * it is a cost the app can state without claiming knowledge it does not have.
 */
const MATERIAL_VOLUME_SHIFT = 0.25

export interface MuscleVolumeChange {
  group: MuscleGroup
  before: number
  after: number
  direction: 'down' | 'up'
  /** Share of the original, e.g. 0.36 for a 36% move. */
  fraction: number
}

/** The biggest material move in weekly sets for one muscle group, or null. */
export function muscleVolumeChange(
  before: MesocycleWeek | undefined,
  after: MesocycleWeek | undefined,
): MuscleVolumeChange | null {
  const b = weeklySetsByMuscle(before)
  const a = weeklySetsByMuscle(after)
  const groups = new Set<MuscleGroup>([...Object.keys(b), ...Object.keys(a)] as MuscleGroup[])
  let worst: MuscleVolumeChange | null = null
  for (const group of groups) {
    const bn = b[group] ?? 0
    const an = a[group] ?? 0
    if (bn === 0) continue
    const delta = an - bn
    if (delta === 0) continue
    const fraction = Math.abs(delta) / bn
    if (fraction < MATERIAL_VOLUME_SHIFT) continue
    const change: MuscleVolumeChange = {
      group, before: bn, after: an, direction: delta < 0 ? 'down' : 'up', fraction,
    }
    if (!worst || fraction > worst.fraction) worst = change
  }
  return worst
}

// ---------------------------------------------------------------------------
// WHERE THEY ARE — the facts the tier rules read.
// ---------------------------------------------------------------------------

/** The phases where the barbell lift itself is the point, so a substitution costs specificity. */
const STRENGTH_PHASES = ['Maximal Strength', 'Power & Expression']
/** The phases whose whole job is accumulating work, so a standing volume cut fights them. */
const ACCUMULATION_PHASES = ['Hypertrophy', 'Metabolic Conditioning', 'Consolidation']

export const isStrengthPhase = (week: MesocycleWeek | undefined): boolean =>
  !!week?.phase_label && STRENGTH_PHASES.includes(week.phase_label)

export const isAccumulationPhase = (week: MesocycleWeek | undefined): boolean =>
  !!week?.phase_label && ACCUMULATION_PHASES.includes(week.phase_label)

/**
 * The starting-out plan gets NO cost lines at all — Ashley's own ordering:
 * consistency beats every other consideration there, and the cost of any edit
 * is small next to not turning up. Read from the profile's start preference
 * rather than from the plan's shape, because that is where the answer lives.
 */
export const isStartingOut = (profile: UserProfile): boolean =>
  profile.start_preference === 'move_more'

// ---------------------------------------------------------------------------
// THE GOAL'S OWN TERMS
// ---------------------------------------------------------------------------

// MOVED TO `coach-voice.ts`, 15 Sep 2026, and the reason is the measurement.
//
// `GOAL_NOUN` used to be declared here with FOUR goals and exactly ONE call
// site, inside a `free(...)` reason string — and every reader of a
// `Tradeoff.reason` only re-wraps it into another reason, so nothing rendered
// it. The app had a per-goal vocabulary written down that no person had ever
// read. `whyVolumeMatters` sat beside it and WAS live, so the two halves of one
// table had opposite fates purely by where they happened to be called.
//
// Both now live in the shared phrasebook, where `meal-tradeoff.ts` — which
// inlines its own `goal === 'fat_loss' ? … : …` ternaries today — can reach
// them without importing this module's weight.
const whyVolumeMatters = (goal: FitnessGoal, group: MuscleGroup): string =>
  GOAL_TERMS[goal].whyVolume(GROUP_LABEL[group])

// ---------------------------------------------------------------------------
// THE SCORE, AS WORDS
// ---------------------------------------------------------------------------

/** What each dimension means to a person. The score itself is never shown — Ashley's ruling, 13 Sep 2026. */
const DIMENSION_IN_WORDS: Record<DimensionKey, string> = {
  timeFit: 'the session stops fitting the time you set aside',
  structure: 'the session loses its shape — the order and the set counts stop lining up',
  progression: 'the week stops building on the one before it',
  selection: 'the week stops covering everything it should',
  goalAlignment: `it pulls the plan away from what you're training for`,
  primerFit: 'the warm-up stops matching the work',
}

export interface ScoreDrop {
  dimension: DimensionKey
  /** How far it fell, in the scorer's own unit (0.4 = one rule newly violated). */
  lost: number
}

/**
 * Which dimension the edit hurt most, if any hurt materially.
 *
 * DELTAS ONLY, NEVER AN ABSOLUTE. `skipComparisons` changes goalAlignment's
 * denominator, so a score computed this way cannot be held against
 * test:quality's 7.2 floor — see ScoreOptions' own note. Comparing a before
 * against an after computed the same way is sound; quoting either number is
 * not, and nothing here does.
 */
export function scoreDrop(
  profile: UserProfile,
  before: MesocycleWeek[],
  after: MesocycleWeek[],
  exclusions?: string[],
): ScoreDrop | null {
  const key = `tradeoff:${profile.id ?? 'anon'}`
  const b = scorePlan(profile, before, key, { skipComparisons: true, skipConsistency: true, exclusions })
  const a = scorePlan(profile, after, key, { skipComparisons: true, skipConsistency: true, exclusions })
  let worst: ScoreDrop | null = null
  for (const dimension of DIMENSION_KEYS) {
    const lost = b.dimensions[dimension].points - a.dimensions[dimension].points
    // ONE_RULE is the scorer's own penalty for a distinct rule newly broken.
    // Anything under it is rounding, not a finding.
    if (lost < ONE_RULE - 1e-9) continue
    if (!worst || lost > worst.lost) worst = { dimension, lost }
  }
  return worst
}

// ---------------------------------------------------------------------------
// THE PINNED TIER-2 LIST
//
// Seven cases, written down rather than left to the scorer, because these are
// the ones a coach would stop on and the scorer cannot see all of them. Each
// carries the question it asks. Anything NOT here and not a score drop is
// tier 1 at most — that is what stops "ask first" spreading into nagging.
// ---------------------------------------------------------------------------

export interface EditContext {
  profile: UserProfile
  /** The live plan before the edit. */
  before: MesocycleWeek[]
  /** The trial — the same call confirm makes. */
  after: MesocycleWeek[]
  weekNumber: number
  dayName: string
  kind: EditKind
  /** 'today' touches this week only; 'permanent'/'ongoing' reaches the rest of the block. */
  scope: EditScope
  /** The exercise being swapped, removed, added or banned, where there is one. */
  exerciseName?: string
  /** The replacement, on a swap. */
  newExerciseName?: string
  /**
   * How many times this same weekday has already been shortened this block,
   * and how many protein removals this week — counts the CALLER owns, because
   * they need history this pure module must not fetch. Absent means zero.
   */
  priorShorteningsThisBlock?: number
  /**
   * The trainee's own banned exercises — ADDED 22 Sep 2026, threaded down to
   * scorePlan so a person who has banned every loaded option in a pattern
   * isn't charged a cost for the band the app correctly gave them. Absent
   * means `[]`, same as before this existed.
   */
  exclusions?: string[]
}

const weekOf = (meso: MesocycleWeek[], n: number) => meso.find(w => w.week_number === n)
const dayOf = (week: MesocycleWeek | undefined, name: string): WorkoutDay | undefined =>
  week?.days.find(d => d.day === name)

const isMainLift = (week: MesocycleWeek | undefined, dayName: string, exerciseName: string): boolean => {
  const ex = dayOf(week, dayName)?.exercises.find(e => e.name.toLowerCase() === exerciseName.toLowerCase())
  return ex?.tier === 'tier_1_primary'
}

/** True when the named exercise is loaded by a barbell — the thing a machine cannot carry over to. */
const isBarbell = (name: string | undefined): boolean => {
  if (!name) return false
  const entry = entryFor(name)
  return !!entry?.equipment.some(e => e.toLowerCase().includes('barbell'))
}

/** True when the named exercise is a fixed-path machine — no stabilising, so the carry-over argument applies. */
const isMachine = (name: string | undefined): boolean => {
  if (!name) return false
  const entry = entryFor(name)
  return !!entry?.equipment.some(e => /machine|cable|smith/i.test(e))
}

// ---------------------------------------------------------------------------
// THE ANSWER
// ---------------------------------------------------------------------------

const free = (reason: string): Tradeoff => ({ tier: 0, cost: null, alternatives: [], question: null, reason })

/**
 * What this change costs, and how firm to be about it.
 *
 * Called with a TRIAL — the same edit confirm will make, already run. It reads
 * and never writes, and the caller throws the trial away.
 */
export function assessEdit(ctx: EditContext): Tradeoff {
  const { profile, before, after, weekNumber, dayName, kind, scope, exerciseName, newExerciseName, exclusions } = ctx
  const goal = (profile.fitness_goal ?? 'hypertrophy') as FitnessGoal

  // NOTHING IS EVER CHARGED TO SOMEONE STARTING OUT. First, before any other
  // rule, so no later branch can sneak a cost line onto their card.
  if (isStartingOut(profile)) return free('starting out — consistency beats every other consideration')

  const beforeWeek = weekOf(before, weekNumber)
  const afterWeek = weekOf(after, weekNumber)

  // A DELOAD MADE LIGHTER IS THE PLAN WORKING. Never charged for, and checked
  // before the pinned list so the "added to a deload" case below cannot catch
  // a reduction by accident.
  if (beforeWeek?.is_deload && (kind === 'volume_lighter' || kind === 'shorten' || kind === 'remove')) {
    return free('making a deload lighter is the deload doing its job')
  }

  const volume = muscleVolumeChange(beforeWeek, afterWeek)
  const drop = scoreDrop(profile, before, after, exclusions)

  // --- TIER 2: the seven pinned cases ------------------------------------
  //
  // Each returns its own question. The caller adds DO_IT_ANYWAY.

  // 1. A standing volume cut during the phase whose point is accumulating work.
  if (kind === 'volume_lighter' && scope === 'permanent' && isAccumulationPhase(beforeWeek)) {
    return {
      tier: 2,
      cost: `This block is the one that builds ${goal === 'fat_loss' ? 'the muscle you\'re protecting' : 'the work'} up, and an ongoing cut reaches its heaviest weeks too.`,
      alternatives: [
        { label: 'Just today', note: 'back to normal next week', prompt: 'make today lighter, just today' },
      ],
      question: `Happy to take it down — is this a today thing, or is every week too much at the moment?`,
      reason: 'ongoing volume cut during an accumulation phase',
    }
  }

  // 2 and 3. Losing a main lift in a strength phase — by removal, ban, or a
  // swap onto a machine. The lift IS the block.
  if (isStrengthPhase(beforeWeek) && exerciseName && isMainLift(beforeWeek, dayName, exerciseName)) {
    if (kind === 'remove' || kind === 'ban') {
      return {
        tier: 2,
        cost: `${exerciseName} is the lift this block is built around — the rest of ${dayName} is arranged to support it.`,
        // THE CHIPS ANSWER THE QUESTION. Corrected 15 Sep 2026: this asked
        // "what's going on with it?" and offered "Swap it instead / Just today
        // / Do it anyway", none of which is an answer. A question whose
        // buttons do not answer it teaches people to ignore the buttons.
        //
        // The reason chips ARE the answer set, which is also why a reason ask
        // and a tier-2 ask never stack into two questions: where both apply,
        // they are one question. See edit-reason.ts.
        alternatives: reasonChipsFor('remove'),
        question: `${exerciseName} is what this block is built around. What's going on with it?`,
        reason: 'removing or banning a main lift during a strength phase',
      }
    }
    if (kind === 'swap' && scope === 'permanent' && isBarbell(exerciseName) && isMachine(newExerciseName)) {
      return {
        tier: 2,
        cost: `A machine builds the muscle but won't carry over to your ${exerciseName.toLowerCase()} the way a free-weight version does, and that carry-over is what this block is for.`,
        alternatives: [
          { label: 'Just today', note: 'the barbell version is back next week', prompt: `swap ${exerciseName} for ${newExerciseName} today only` },
        ],
        question: `I can do that. For the rest of the block, or just today? A machine won't carry over to your ${exerciseName.toLowerCase()} the way the free-weight version does.`,
        reason: 'barbell main lift swapped to a machine for the block, during a strength phase',
      }
    }
  }

  // 4. Adding work to a recovery week.
  if (beforeWeek?.is_deload && (kind === 'add' || kind === 'volume_heavier')) {
    return {
      tier: 2,
      cost: `This is your recovery week — it's deliberately lighter so the next block starts fresh.`,
      alternatives: [
        { label: 'Next week instead', note: 'when the load comes back up', prompt: 'add it next week instead' },
      ],
      question: `That's your deload week — it's light on purpose so you come back stronger. Still want it in, or shall I put it in next week?`,
      reason: 'adding work to a deload week',
    }
  }

  // 5. The third time the same weekday has been shortened this block. Not a
  // one-off any more; it is a session-length setting that is wrong.
  if (kind === 'shorten' && (ctx.priorShorteningsThisBlock ?? 0) >= 2) {
    return {
      tier: 2,
      cost: `That's the third ${dayName} you've had to cut short this block.`,
      alternatives: [
        { label: 'Just today', note: 'nothing else changes', prompt: `shorten ${dayName} today only` },
      ],
      question: `That's three ${dayName}s running. Shall I make ${dayName} a shorter session for good, so it fits without cutting?`,
      reason: 'third shortening of the same weekday in a block',
    }
  }

  // 6. A main lift moved behind the work it is supposed to come before,
  // during a strength phase.
  if (kind === 'reorder' && isStrengthPhase(beforeWeek) && exerciseName && isMainLift(beforeWeek, dayName, exerciseName)) {
    const afterDay = dayOf(afterWeek, dayName)
    const idx = afterDay?.exercises.findIndex(e => e.name.toLowerCase() === exerciseName.toLowerCase()) ?? -1
    const total = afterDay?.exercises.length ?? 0
    if (idx >= 0 && total > 1 && idx > total / 2) {
      return {
        tier: 2,
        cost: `You'll come to ${exerciseName} tired, and this block is built on that lift being fresh.`,
        alternatives: [
          { label: 'Leave the order', note: 'main lift stays first', prompt: `leave ${dayName} in its current order` },
        ],
        question: `I can move it — you'll be hitting ${exerciseName} tired, so don't chase your usual numbers. Still want it later in the session?`,
        reason: 'main lift moved into the back half of a strength-phase session',
      }
    }
  }

  // A CHANGE OF ORDER THAT LEAVES THE WARM-UP MOVE BEHIND THE WORK IT PREPARES (19 Nov 2026). Tier 1: said, allowed.
  // Checked before the volume and score branches because a reorder changes neither (order carries no load), so
  // nothing below would ever say it: the scorer reads warm-up order in week 1 only.
  if (kind === 'reorder') {
    const late = warmUpNowAfterWork(dayOf(beforeWeek, dayName)?.exercises ?? [], dayOf(afterWeek, dayName)?.exercises ?? [])
    if (late) return { tier: 1, cost: late, alternatives: [], question: null, reason: 'the warm-up move now comes after working sets' }
  }

  const said = volume ? saidSets(volume.before, volume.after) : { before: 0, after: 0 }

  // 7. A big, lasting loss of work for one muscle. The scorer cannot see this
  // — it has no per-muscle rule — which is exactly why it is pinned.
  if (volume && volume.direction === 'down' && volume.fraction >= 0.4 && scope === 'permanent') {
    const g = GROUP_LABEL[volume.group]
    return {
      tier: 2,
      cost: `That takes your ${g} from ${said.before} sets a week to ${said.after}, for the rest of the block — ${whyVolumeMatters(goal, volume.group)}.`,
      alternatives: [
        { label: 'Just today', note: 'next week is unchanged', prompt: `${kind === 'remove' ? 'drop' : 'change'} it for today only` },
        { label: 'Put something else there', note: `keeps the ${g} work`, prompt: `replace it with something else for ${g}` },
      ],
      question: `That would take your ${g} from ${said.before} sets a week down to ${said.after} for the rest of the block. Just today, or is there something about it you want gone for good?`,
      reason: `lasting ${Math.round(volume.fraction * 100)}% drop in weekly ${volume.group} sets`,
    }
  }

  // --- TIER 1: it costs something, and the card says so -------------------

  if (volume && volume.direction === 'down') {
    const g = GROUP_LABEL[volume.group]
    return {
      tier: 1,
      cost: `Your ${g} ${groupVerb(g, 'goes', 'go')} from ${said.before} sets this week to ${said.after} — ${whyVolumeMatters(goal, volume.group)}.`,
      alternatives: scope === 'permanent'
        ? [{ label: 'Just today', note: 'next week is unchanged', prompt: 'do it for today only' }]
        : [],
      question: null,
      reason: `${Math.round(volume.fraction * 100)}% drop in weekly ${volume.group} sets`,
    }
  }

  if (volume && volume.direction === 'up' && volume.fraction >= 0.4) {
    const g = GROUP_LABEL[volume.group]
    return {
      tier: 1,
      // UP is a cost too, and saying so is the honest half of "add it and say
      // the session is longer". More is not free; it is recovery you spend.
      //
      // CORRECTED 9 Oct 2026 (CSCS review). This said "past the point where
      // more does more, for most people" on ANY 40% rise, so 3 -> 6 chest sets
      // a week (well under the usual productive range) was called too much.
      // That is a claim about an absolute ceiling, and the comment above
      // muscleVolumeChange explains why the app holds none: its counting is
      // generous and it would fire wrongly. The cost it CAN state is relative,
      // so that is what it says.
      cost: `Your ${g} ${groupVerb(g, 'goes', 'go')} from ${said.before} sets this week to ${said.after} — that's more to recover from before the next session that trains it.`,
      alternatives: [
        { label: 'Swap one out instead', note: `keeps the ${g} work where it was`, prompt: `swap something out for it instead of adding` },
      ],
      question: null,
      reason: `${Math.round(volume.fraction * 100)}% rise in weekly ${volume.group} sets`,
    }
  }

  if (drop) {
    return {
      tier: 1,
      cost: `Worth knowing: ${DIMENSION_IN_WORDS[drop.dimension]}.`,
      alternatives: scope === 'permanent'
        ? [{ label: 'Just today', note: 'next week is unchanged', prompt: 'do it for today only' }]
        : [],
      question: null,
      reason: `score drop on ${drop.dimension} (${drop.lost.toFixed(1)})`,
    }
  }

  return free(`no material change to weekly volume or plan quality (${GOAL_TERMS[goal].noun})`)
}

// ---------------------------------------------------------------------------
// PUTTING IT ON A CARD, AND ASKING BEFORE ONE EXISTS
//
// STRUCTURALLY TYPED ON PURPOSE. The real diff type lives in
// pending-actions-store.ts, which imports supabase.ts, which reads
// import.meta.env at module-evaluation time — so importing it here would make
// this module unloadable in a plain-node gate, and this module's whole value
// is that a gate can run it. The shape below is the part of ProposalDiff these
// functions touch; TypeScript checks the real one against it at the call site.
// ---------------------------------------------------------------------------

/** Identifies the thing being asked about, so the ask happens once per block per thing. */
export function askKey(ctx: Pick<EditContext, 'kind' | 'dayName' | 'exerciseName'>, blockNumber: number): string {
  return `${blockNumber}:${ctx.kind}:${(ctx.exerciseName ?? ctx.dayName).toLowerCase()}`
}


// ---------------------------------------------------------------------------
// RE-EXPORTED, so nothing that already imports from here has to move.
//
// The split is about what each half DRAGS IN, not about who calls what:
// everything below is pure over a Tradeoff and needs neither the exercise
// catalogue nor the scorer, which is why the Nutrition screen can reach it
// without pulling 24 kB of exercise data into the first load. See
// tradeoff-shape.ts's own note for the measurement.
// ---------------------------------------------------------------------------
export {
  DO_IT_ANYWAY, applyTradeoff, askText, shouldAsk, askIsAllowed, downgradeToCard,
} from './tradeoff-shape'
export type {
  EditTier, EditScope, TradeoffAlternative, Tradeoff, TradeoffCardFields, AskGuards,
} from './tradeoff-shape'
