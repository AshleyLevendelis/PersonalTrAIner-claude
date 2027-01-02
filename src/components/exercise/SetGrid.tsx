// ---------------------------------------------------------------------------
// Replaces ExercisePlan.tsx's inline SetLogger (LAYOUT-DESIGN.md §3.3/§7.1
// P2). Same row semantics and the same local-first save contract, but data
// now comes entirely from useActiveSession: existingLogs from
// hook.setsFor(exerciseId) (never a todayLogs prop filtered locally),
// ghosts from hook.ghosts/loadGhosts (the one fetcher app-wide — F1), saves
// through hook.logSet so the hook's `logs` stay the single source of truth
// instead of a parent-level onLogSaved splice.
//
// Row numbering uses session-derive's gap-preserving computeSetRowNumbers
// instead of a flat extraSets counter — "Remove this set" doesn't ship
// until P3's active mode, so extraSetNumbers only ever grows here, but the
// contract already matches what P3 needs.
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from 'react'
import { holdAt, holdLine, holdStop, holdTarget } from '@/lib/hold-countdown'
import React from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Check, ChevronDown, Disc, Dumbbell, Plus, RotateCcw, Trophy, Trash2 } from 'lucide-react'
import { InlineRest, restBelongsToSet } from './InlineRest'
import { useActiveSession } from '@/hooks/useActiveSession'
import { prescriptionUnit } from '@/lib/set-log-store'
import { computeSetRowNumbers, nextExtraSetNumber, filterWarmupSets, filterDropSets, rowKey, setLabel, setLabelLong, liveRamp, set1SaidKg, warmupRowNumbersOf, warmupTickRefused, type SetRef } from '@/lib/session-derive'
import { tooEasyMove } from '@/lib/progression-engine'
import { lifterContextOf } from '@/lib/lifter-context'
import { lastTime, sameAsSet, setReading, loggedSetReading, loggedCountLabel, SET_WAITING_TO_SEND, SET_DID_NOT_SAVE, FIRST_LOG_NOTE, EFFORT_ASK, effortLabel, effortLine, setNudgeLine, warmupAtWorkingWeight } from '@/lib/coach-voice'
import { repRange, setNudgeFor, type SetNudge } from '@/lib/set-nudge'
import { bodyweightEffortLine, bodyweightSetNudge, bodyweightOfferOpen, type BodyweightAllowance } from '@/lib/bodyweight-progression'
import { checkForPR, getTopPRSet, toSessionSets, isFirstTimeLogged } from '@/lib/pr-engine'
import { getExerciseEntry, isBandEquipped } from '@/lib/exercise-db'
import { isExternallyLoaded, loadingMode, roundToPlate, plateStepKg, takesPlateCalculator, plateBarKg, probeNextKg, unloadedLoadLabel } from '@/lib/load-prescription'
import { checkLoggedSetWeight, typedWeightQuestion, MAX_LOGGABLE_SET_KG, repsLookImpossible, prescribedRepsHigh } from '@/lib/set-plausibility'
import { blankWeightFor, blankWorkingRepsFor, carriedWeightFor, tickedRepsFor, tooMuchTodayKg, type BlankWeight } from '@/lib/set-row'
import type { UserProfile } from '@/lib/types'
import { EFFORT_RPE, PROBE_RPE, effortFromRpe, type LiftEffort } from '@/lib/lift-effort'
import { restAfterWarmupSeconds, restBetweenWarmupsSeconds, warmupRestLabel } from '@/lib/warmup-rest'
import { parseRestSeconds } from '@/lib/session-duration'

// REPLACED 8 Sep 2026 by set-plausibility.ts's MAX_LOGGABLE_SET_KG. The old
// constant here was 9999.99 — the width of the database column, not a claim
// about lifting — so 500kg on a 24kg dumbbell passed it without comment.
const MAX_REPS = 999
/**
 * A TIMED set's box holds SECONDS, not reps (QA, 10 Nov 2026: a 20-minute elliptical in a swapped-in cardio session is
 * "1200", and the reps ceiling of 999 refused it for good, so the session could not be logged past it). Three hours.
 */
const MAX_SECONDS = 3 * 60 * 60
/** The box's ceiling for this kind of set: seconds for a hold, an interval or steady cardio, reps otherwise. */
export function maxCountFor(prescriptionType: string | undefined): number {
  return prescriptionType === 'time' || prescriptionType === 'intervals' || prescriptionType === 'steady_state' ? MAX_SECONDS : MAX_REPS
}

/** Keeps the row a lifter is actively editing above the soft keyboard (LAYOUT-DESIGN.md §7.6) — scrollIntoView on focus, not on every keystroke. */
function scrollRowIntoView(e: React.FocusEvent<HTMLInputElement>) {
  e.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' })
}

interface SetInputState {
  weight: string
  reps: string
  isBodyweight: boolean
}

export interface SetGridProps {
  exerciseName: string
  /** Stable logging identity (C0) — plan-attached id, or the slug of a custom exercise's name. */
  exerciseId: string
  totalSets: number
  prescribedReps?: string
  /** Drives the logging column's label — a distance carry logs meters, a hold logs seconds, an interval logs work seconds, never a generic "Reps". */
  prescriptionType?: string
  restTime?: string
  /**
   * True when this grid is rendered inside a superset, which already owns a
   * rail of its own.
   *
   * A RAIL MEANS GROUPING AND NEVER MEANING (Ashley's handoff, 19 Sep 2026),
   * so the phase rails are DROPPED here rather than nested — two rails side by
   * side would both be claiming to say what belongs with what. The ramp is
   * still marked, by the violet row label and the violet save button, because
   * that is colour doing its own job: saying what a set counts as.
   */
  insideSuperset?: boolean
  tier?: string
  suggestedLoadKg?: number | null
  /**
   * The prescribed build-up, resolved to kg by the ONE place that does that
   * (`formatRampSets`) and passed down rather than re-derived here. It
   * re-derives per render off the CURRENT suggested_load_kg, which is exactly
   * why a warm-up row must never take a ghost from last week.
   */
  rampSets?: { setNumber: number; kg?: number; reps: number; percent?: number }[]
  /** 'kg' | 'bodyweight' | 'stale' — a stale ramp names an exercise this row is no longer for, so it prescribes nothing. */
  rampKind?: 'kg' | 'bodyweight' | 'stale'
  /**
   * The build-up rows this grid DRAWS, told to the row above it (the lead's review of 3d32785, L3): the ramp's cue names
   * the rows on screen, which a typed set 1 re-works (liveRamp). Called whenever the count or the first row changes.
   */
  onBuildUpDrawn?: (drawn: { rows: number; fromBar: boolean }) => void
  /**
   * The unit the weight column is in — "kg per hand" for a dumbbell pair,
   * "kg (single side)" for a one-sided lift, plain "kg" otherwise.
   *
   * Passed DOWN from the plan's own formatted string rather than re-derived
   * here from the exercise name. Three copies of the per-side rule is what
   * produced the original single-implement bug; this component already has
   * two numbers it must not disagree with (the prescription above it and the
   * value it stores), and a third derivation is where they would diverge.
   *
   * It matters more here than anywhere else on the screen: the column is not
   * just telling someone a number, it is asking them for one. An unlabelled
   * "14" invites a log of 28 from anyone who loaded two 14s and read the
   * prescription as a total — and the set logs carry no unit of their own to
   * catch it with.
   */
  loadUnitLabel?: string
  /** Per-set breakdown (ramping or straight) — indexed by set number - 1. Falls back to suggestedLoadKg for any set beyond this array. */
  perSetLoadKg?: (number | null)[]
  /** Flips the weight input's helper copy from "here's the default" to "log what you actually lifted." */
  loadIsEstimate?: boolean
  /**
   * Week one, nothing verified: the week is a SEARCH for the weight, and the
   * grid has to look like one. Set 1 keeps its pre-fill — the printed number
   * IS the instruction for the probe. Sets 2 and beyond have NO default: an
   * untouched box refuses instead of logging the guess, and once the
   * previous set is logged a row of chips (same / +5% / +10%) offers the next
   * weight off what was actually lifted. Ashley, 10 Sep 2026, after training
   * on the old version: the weights were too light, and a tick on an
   * untouched box had been quietly logging the guess as her working weight.
   */
  calibration?: boolean
  /**
   * ASK HOW THE LIFT FELT, once its working sets are done (his ruling, 11 Nov 2026, "One tap per lift"). The parent
   * decides WHEN the answer can mean something (a loaded lift with a number, not a deload or calibration week); the
   * grid knows when the sets are done. The answer is kept as the effort on the lift's last working set, the column a
   * set the coach logs already fills, and the weight rule reads it next time (progression-engine.ts).
   */
  askEffort?: boolean
  /**
   * The first session back after a break, with eased weights (layoff.ts, 8 Oct 2026).
   * Last time's numbers are from before the break: shown, they would read as the ask,
   * and a blank tick would log them. So they step aside and the boxes show today's eased
   * prescription, with no "last time" marker claiming otherwise.
   */
  ignoreLastTime?: boolean
  /** No weight goes UP by itself today: from 28 weeks pregnant, or a lift eased for being away (set-nudge noUp). */
  noHeavierToday?: boolean
  /** The reps on every set the card says will move the weight (reps first on a small load), so the effort line agrees. */
  repsPromise?: number
  /**
   * A BODYWEIGHT LIFT COUNTED IN REPS (bodyweight-progression.ts, 4 Dec 2026): the effort answer speaks of a harder
   * version, not a weight, and a set 3+ reps over the top makes the next set the harder option. `addedLoad` is what
   * opens added weight to him (null: the slower lowering only).
   */
  bodyweightLift?: { allowance: BodyweightAllowance | null; belted: boolean; addedKg?: number | null } | null
  /**
   * Needed only to judge a typed weight against what this trainee can
   * actually load — see set-plausibility.ts.
   *
   * The PROFILE goes down rather than a pre-computed ceiling, which is the
   * opposite of loadUnitLabel's rule above, and deliberately: the two SetGrid
   * parents (the plan rows and Additional Work) would each have to derive the
   * ceiling, and two copies of that derivation is the exact shape this file's
   * other doc comment warns about. One copy lives in set-plausibility.ts and
   * both parents hand it the same input.
   *
   * Absent means the check falls back to its absolute bound alone. That is
   * the honest degradation: with no profile the app knows nothing about what
   * this person owns.
   */
  profile?: UserProfile | null
  onSetCompleted?: (exerciseName: string, setNumber: number, weight: number, reps: number, rest: string, sets: number, prescribedReps: string, tier?: string) => void
  onOpenPlateCalc?: (weight: number, barKg?: number) => void
  /**
   * THE RAMP FOLDS INTO ONE ROW (tab polish, Exercise 2a, 31 Oct 2026). With a
   * toggle, the build-up rows sit behind a 44px "Ramp up" row; open, they are
   * the SAME loggable rows as ever (her 17 Sep "a box for every set,
   * labelled"), never counted. Without one (Additional Work) nothing folds.
   */
  /** Her choice for this lift this session; undefined = the default (open while a build-up row is still to do). */
  rampOpen?: boolean
  onToggleRamp?: (open: boolean) => void
  /**
   * The app tour's effort stop (22 Nov 2026, tour-stage.ts): the question shown under this lift before its sets are
   * in, so the stop shows what it describes. Nothing can be answered: with no last set, an answer writes nothing.
   */
  tourEffortPreview?: boolean
  // REMOVED 5 Sep 2026: onFirstEverLog. It was declared here, forwarded by
  // ExerciseRow, and fired on the right condition — and no parent anywhere in
  // the app ever passed one, so the "one-time celebration" its doc comment
  // described has never happened once. Deleting the chain rather than
  // inventing the celebration: what that moment should actually show a
  // trainee is a product decision, not a wiring gap to paper over.
}

export function SetGrid({
  tourEffortPreview = false,
  exerciseName,
  exerciseId,
  totalSets,
  prescribedReps,
  prescriptionType,
  restTime,
  insideSuperset,
  tier,
  suggestedLoadKg,
  loadUnitLabel,
  perSetLoadKg,
  loadIsEstimate,
  rampSets,
  rampKind,
  onBuildUpDrawn,
  calibration = false,
  askEffort = false,
  ignoreLastTime = false,
  noHeavierToday = false,
  repsPromise,
  bodyweightLift = null,
  profile,
  onSetCompleted,
  onOpenPlateCalc,
  rampOpen: rampChoice,
  onToggleRamp,
}: SetGridProps) {
  const {
    profileId, date: today, dayName, liveWeek, logs, setsFor, ghosts, loadGhosts, logSet, deleteSet, retrySet, refresh,
    setDraft, saveSetDraft, clearSetDrafts, extraSetsFor, setExtraSets,
    restEndsAt, restLabel, restTargetSetNumber, dismissRest, setsKnown, loadState,
  } = useActiveSession()
  const rest = { restEndsAt, restLabel, restTargetSetNumber }

  useEffect(() => {
    loadGhosts(exerciseId)
  }, [loadGhosts, exerciseId])

  // Cleanup round, defect 4: the BW toggle only makes sense on a movement
  // that's actually plausible bodyweight — a loaded barbell/dumbbell
  // compound with a prescribed working weight has nowhere for "bodyweight"
  // to mean anything. Keyed off !isExternallyLoaded (the same function
  // load-prescription.ts and warmup.ts use for this exact distinction),
  // NOT a raw `equipment.includes('bodyweight')` check — an apparatus-using
  // bodyweight movement like Pull-Ups (equipment: ['pull-up bar']) has no
  // literal 'bodyweight' tag but is still bodyweight-or-weighted in
  // practice, and hiding the toggle there would be wrong in the other
  // direction. Unresolved/custom exercises (off-plan chat logs) fall back
  // to showing the toggle — better an occasional unnecessary button than
  // hiding it for a movement we simply don't have catalog data for.
  const catalogEntry = getExerciseEntry(exerciseName)
  // A warm-up move's sets are not working sets, and the session's count leaves them out.
  const isPrep = tier === 'tier_0_primer' || catalogEntry?.mechanics_tier === 'primer'
  const isBodyweightCapable = catalogEntry ? !isExternallyLoaded(catalogEntry) : true
  const catalogEntryIsLoaded = catalogEntry ? isExternallyLoaded(catalogEntry) : false
  /**
   * A band move carries no kilograms: no weight box, no bodyweight switch (R5, 11 Dec 2026). Only where the band is the
   * move's resistance: a drill done with a band OR bodyweight (a clamshell) keeps its box, since it can be either.
   */
  const bandOnly = catalogEntry ? isBandEquipped(catalogEntry) && !catalogEntry.equipment.includes('bodyweight') && !isExternallyLoaded(catalogEntry) : false

  // THE CALIBRATION SEARCH ONLY APPLIES WHERE THERE IS A WEIGHT TO SEARCH
  // FOR. Every rule below — no default on sets 2+, a refused tick on an
  // empty box, the next-weight chips — exists because week one's number is a
  // guess that must be replaced by a real one. On a push-up there is no
  // guess and nothing to type, and asking for one turns a bodyweight set
  // into a box that cannot be ticked. Caught in the browser, 10 Sep 2026:
  // Scapular Push-Ups sitting above the bench press with "type it" in its
  // weight column. Same test the plan re-anchor uses for what counts as
  // evidence (calibration-anchor.ts), so the screen and the engine agree on
  // which lifts this week is about.
  const calibrationProbe = calibration && suggestedLoadKg != null && !!catalogEntry && isExternallyLoaded(catalogEntry)
  // On the four lifts you can hang weight from (accepts_added_load — pull-ups,
  // chin-ups, dips), the weight box means ADDED weight, not the weight of the
  // thing being lifted. Typing 15 here used to write weight_kg 15 with
  // is_bodyweight false — "this pull-up weighed 15kg" — a row indistinguishable
  // from an ordinary 15kg lift. Same field, different question, which is why
  // the value goes to its own column rather than being reinterpreted.
  const takesAddedLoad = catalogEntry?.accepts_added_load === true

  /**
   * WHAT A DROP DROPS TO — a quarter off the row above, snapped to what can
   * actually be loaded.
   *
   * 25% is the middle of the 20-30% a drop set conventionally takes off, and
   * it is a STARTING NUMBER in a box, never a prescription: nothing in the
   * plan asked for this set, so the app's job is to save typing, not to tell
   * anyone how heavy to go.
   *
   * FORCED AT LEAST ONE STEP BELOW THE BASE, which is the calibration
   * ladder's rule in the other direction and for the same measured reason: on
   * a 20kg dumbbell with a 2kg step, 25% rounds straight back to 20 and the
   * "drop" offers the weight just lifted. Never below one step, so it can
   * never offer 0 on a lift that needs a weight.
   */
  const dropWeightFrom = (baseKg: number): number => {
    const mode = catalogEntry ? loadingMode(catalogEntry) : 'stack'
    const step = plateStepKg(mode, baseKg, true)
    const snapped = roundToPlate(baseKg * 0.75, mode)
    return Math.max(step, Math.min(snapped, baseKg - step))
  }
  /** The row a drop steps down FROM: the drop above it where there is one, the parent set otherwise. */
  const rowAboveDrop = (ref: SetRef) => ((ref.dropIndex ?? 0) > 1
    ? dropLogs.find(l => l.set_number === ref.setNumber && (l.drop_index ?? 0) === (ref.dropIndex ?? 0) - 1)
    : existingLogs.find(l => l.set_number === ref.setNumber))

  const existingLogs = setsFor(exerciseId, exerciseName)
  // THE BEST'S BADGE IS READ OFF THE SETS, every time they are drawn (22 Dec 2026): kept as something set at the tap, it
  // went when he left the tab and came back on another set when he logged the next one.
  const topPr = profileId && existingLogs.length > 0 && (prescriptionType ?? 'reps') === 'reps' ? getTopPRSet(profileId, exerciseName, toSessionSets(existingLogs), today) : null
  const topPrRow = topPr ? rowKey({ kind: 'working', setNumber: topPr.setNumber }) : null
  // THE LAST WORKING SET CARRIES THE ANSWER. Asked only when every prescribed working set is in.
  const lastWorkingLog = existingLogs.length >= totalSets && existingLogs.length > 0
    ? existingLogs.reduce((a, b) => (b.set_number > a.set_number ? b : a))
    : null
  const felt = lastWorkingLog ? effortFromRpe(lastWorkingLog.rpe) : null
  // WHAT TOO EASY WILL DO FOR HIM ON THIS LIFT (the lead's review of batch 1, 3a): the weight rule's own answer, so the
  // line never promises a 10% search to a lifter held to one step (or reps first on a small weight).
  const easyMove = tooEasyMove(Math.max(0, ...existingLogs.map(l => Number(l.weight_kg) || 0)), exerciseName, lifterContextOf(profile) ?? {},
    { reps: existingLogs.map(l => Number(l.reps_completed)), target: repsPromise, low: repRange(prescribedReps)?.[0] })
  const sayEffort = (effort: LiftEffort) => {
    if (!lastWorkingLog || !profileId) return
    logSet({
      userId: profileId, date: today, weekNumber: liveWeek, day: dayName, exerciseId, exerciseName,
      setNumber: lastWorkingLog.set_number, weightKg: lastWorkingLog.weight_kg, repsCompleted: lastWorkingLog.reps_completed,
      unit: lastWorkingLog.unit, isBodyweight: lastWorkingLog.is_bodyweight, addedLoadKg: lastWorkingLog.added_load_kg ?? null,
      isWarmup: false, dropIndex: 0,
      // The same answer tapped again takes it back.
      rpe: felt === effort ? null : EFFORT_RPE[effort],
    })
  }
  const ghostValues = ghosts(exerciseId)
  const loggedSetNumbers = existingLogs.map(l => l.set_number)

  // Audit §6.3 — extra rows and typed values both lived in component state
  // only, so a reload (or the browser discarding a backgrounded tab, which
  // is what a locked phone eventually becomes) threw them away mid-session.
  // They live in the session record now, alongside the rest timer and the
  // off-plan declarations, and are cleared per exercise as each set is
  // logged.
  const extraSetNumbers = extraSetsFor(exerciseId)

  // ---------------------------------------------------------------------
  // TWO BLOCKS, ONE GRID — Ashley's ruling, 17 Sep 2026: "a box for every
  // set, labelled". The build-up rows sit above the working rows in the same
  // column layout, so the weight column reads 20 / 47.5 / 66.5 / 95 / 95 / 95
  // straight down as one build. Two separate tables would read as two
  // exercises.
  //
  // A ROW IS A KIND AND A NUMBER. Warm-up 1 and working 1 are different rows
  // everywhere it matters (the database's unique constraint, the offline
  // queue's natural key, the session dedupe), so every piece of state below
  // is keyed on the PAIR. Keyed on the bare number — which is what this
  // component did until today — a value typed into warm-up 2 would appear in
  // working 2, and the armed delete on one would fire on the other.
  // ---------------------------------------------------------------------
  const [inputs, setInputs] = useState<Record<string, SetInputState>>({})
  /**
   * SET 1'S WEIGHT AS HE HAS SAID IT (30 Nov 2026; the lead's review M5): logged, else typed (this session or a draft).
   * Never the printed number: a lifter warming up 40 -> 50 -> 55 toward a heavier set than the plan printed is warming
   * up, and the testing week's first set is a deliberately light probe. Null until he has said one.
   */
  const set1Said = rampKind === 'kg'
    ? set1SaidKg(existingLogs.find(l => l.set_number === 1), inputs[rowKey({ kind: 'working', setNumber: 1 })] ?? setDraft(exerciseId, 1))
    : null
  /** The build-up, worked out again toward that weight (session-derive liveRamp); the printed one until then. */
  const liveRampSets = liveRamp(rampSets, set1Said, suggestedLoadKg, exerciseName)
  const drawnRows = rampKind === 'kg' ? (liveRampSets?.length ?? 0) : null
  const drawnFromBar = rampKind === 'kg' && liveRampSets?.[0]?.percent === 0
  useEffect(() => {
    if (drawnRows != null) onBuildUpDrawn?.({ rows: drawnRows, fromBar: drawnFromBar })
  }, [drawnRows, drawnFromBar, onBuildUpDrawn])
  const warmupLogs = filterWarmupSets(logs, exerciseId, exerciseName)
  const loggedWarmupNumbers = warmupLogs.map(l => l.set_number)
  const prescribedWarmupNumbers = (liveRampSets ?? []).map(r => r.setNumber)
  const extraWarmupNumbers = extraSetsFor(`${exerciseId}#warmup`)
  const warmupRowNumbers = warmupRowNumbersOf(prescribedWarmupNumbers, loggedWarmupNumbers, extraWarmupNumbers)
  const workingRowNumbers = computeSetRowNumbers(totalSets, loggedSetNumbers, extraSetNumbers)

  // -------------------------------------------------------------------
  // DROPS — a continuation of the set above, not a set of its own.
  //
  // MEASURED BEFORE BUILDING, and it changes what this is: NOTHING IN THE
  // PLAN PRESCRIBES A DROP. `Exercise` has no field for one and the
  // generator emits none, so the handoff's "pre-drawn when prescribed"
  // branch has nothing to draw from — every drop row on this screen is one
  // the lifter asked for. Adding a prescription field is a data-model
  // change beyond what was scoped, so it is named rather than assumed.
  //
  // A drawn-but-unlogged drop lives in the SAME durable extras record the
  // warm-up rows use, namespaced per parent set — no new persistence
  // concept, and a reload between sets still finds the row on screen.
  // -------------------------------------------------------------------
  const dropLogs = filterDropSets(logs, exerciseId, exerciseName)
  const dropExtrasKey = (setNumber: number) => `${exerciseId}#drop${setNumber}`
  const dropIndicesFor = (setNumber: number): number[] => Array.from(new Set([
    ...dropLogs.filter(l => l.set_number === setNumber).map(l => l.drop_index ?? 0),
    ...extraSetsFor(dropExtrasKey(setNumber)),
  ])).sort((a, b) => a - b)

  const rowRefs: SetRef[] = [
    ...warmupRowNumbers.map(n => ({ kind: 'warmup' as const, setNumber: n })),
    // INTERLEAVED, NOT GROUPED AT THE END. The card has to read 3, 3·1, 3·2,
    // 4 — the order the work was done in. A drops block underneath would be
    // a second table again, the thing the two-groups layout exists to avoid.
    ...workingRowNumbers.flatMap(n => [
      { kind: 'working' as const, setNumber: n },
      ...dropIndicesFor(n).map(d => ({ kind: 'working' as const, setNumber: n, dropIndex: d })),
    ]),
  ]
  const isWarm = (ref: SetRef) => ref.kind === 'warmup'
  /** The warm-up row directly above Set 1: the only one followed by a rest (warmup-rest.ts). -1 when there is none. */
  const lastWarmupRowIndex = rowRefs.reduce((last, r, i) => (r.kind === 'warmup' ? i : last), -1)
  const isDrop = (ref: SetRef) => (ref.dropIndex ?? 0) > 0
  /** The last logged working set, and the last ROW belonging to it — where the one "add a drop" link sits. */
  const lastLoggedSetNumber = loggedSetNumbers.length ? Math.max(...loggedSetNumbers) : null
  const lastRowIndexOfLastLoggedSet = lastLoggedSetNumber == null
    ? -1
    : rowRefs.reduce((last, r, i) => (r.kind === 'working' && r.setNumber === lastLoggedSetNumber ? i : last), -1)
  // "+ Add warm-up" wherever a build-up makes sense — any externally loaded
  // lift, not only the ones the generator chose to ramp. `needsRampUp` skips
  // tier-2 lifts under 60kg, and those are exactly the rows Ashley filled with
  // her 14/18/20kg build-up on the dumbbell rows. Offering it only where a
  // ramp was prescribed would fix the deadlift and leave the thing she
  // actually reported.
  const showWarmupControls = catalogEntryIsLoaded
  /** The exercise id a row's DRAFT is filed under. Namespaced for warm-ups so logging working set 1 cannot sweep away a typed-but-unsaved warm-up 3 (clearSetDrafts matches on the id prefix). */
  const draftIdFor = (ref: SetRef) => (
    isWarm(ref) ? `${exerciseId}#warmup` : isDrop(ref) ? `${exerciseId}#drop${ref.dropIndex}` : exerciseId
  )
  /**
   * The stored row this ref names, or undefined.
   *
   * ONE RESOLVER FOR ALL THREE KINDS, replacing a pair of helpers that handed
   * back a LIST for the caller to search by set number. That shape cannot
   * express a drop — 3 and 3·1 share a set number — and the two call sites
   * would each have had to remember the second coordinate.
   */
  const loggedRowFor = (ref: SetRef) => (
    isWarm(ref)
      ? warmupLogs.find(l => l.set_number === ref.setNumber)
      : isDrop(ref)
        ? dropLogs.find(l => l.set_number === ref.setNumber && (l.drop_index ?? 0) === ref.dropIndex)
        : existingLogs.find(l => l.set_number === ref.setNumber)
  )

  /**
   * A HOLD TIMER ON A TIMED SET'S ROW (runs 3-4, M42; a countdown since his live session 4 Dec 2026, as the watch
   * runs it): "Start 40s", a get-ready, the hold counting down, a buzz at the end, and the set is logged with the
   * seconds held; Stop logs the seconds reached. Each side for a one-sided hold. One at a time.
   */
  const holdPerSide = prescriptionType === 'time' && !!catalogEntry?.unilateral
  const [holdTimer, setHoldTimer] = useState<{ ref: SetRef; startedAt: number; target: number; ms: number } | null>(null)
  useEffect(() => {
    if (!holdTimer) return
    const id = setInterval(() => {
      // Date.now() as a stopwatch: elapsed time, never a date.
      setHoldTimer(t => (t ? { ...t, ms: Date.now() - t.startedAt } : t))
    }, 250)
    return () => clearInterval(id)
  }, [holdTimer?.startedAt])
  const holdNow = holdTimer ? holdAt(holdTimer.ms, holdTimer.target, holdPerSide) : null
  const holdPhaseSeen = useRef<string | null>(null)
  /** Stopped with one side held (the lead's review M1): the row asks "Log 40 s (one side)" or Discard. */
  const [holdOneSide, setHoldOneSide] = useState<{ ref: SetRef; seconds: number } | null>(null)
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({})
  /** The testing week's answer for each row: how the set above it felt (his "Ask, then fill", 15 Nov 2026). */
  const [probeFeel, setProbeFeel] = useState<Record<string, 'easy' | 'right' | 'hard'>>({})
  /**
   * A weight past what the app believes this trainee can load, said out loud
   * on the row. Separate state from rowErrors because it is a different
   * sentence with a different consequence: an error means the set was NOT
   * logged, a warning means it will be if they mean it. Rendering both in the
   * same destructive red would make "we refused this" and "are you sure?"
   * look identical.
   */
  const [rowWarnings, setRowWarnings] = useState<Record<string, string>>({})
  /**
   * The row whose warning has been read and whose next tap logs anyway —
   * Ashley's ruling, 8 Sep 2026: "warn, second tap logs it."
   *
   * NO TIMEOUT, unlike the armed delete below, and the difference is what the
   * second tap costs. An armed delete left lying around destroys a real row,
   * so it disarms itself after three seconds. An armed "log it anyway" only
   * stores the number they already typed — and the warning sentence on screen
   * says in as many words that tapping again will do that. A timer would make
   * the visible instruction quietly untrue while it was still on screen.
   * Disarmed by editing the weight instead: a new number is a new decision.
   */
  const [confirmWeightSet, setConfirmWeightSet] = useState<string | null>(null)
  const [confirmRepsSet, setConfirmRepsSet] = useState<string | null>(null)
  const [animatingPr, setAnimatingPr] = useState(false)
  /** Armed-then-confirm delete, tap-tap within 3s — no window.confirm (themed-app clash, PWA-suppressible per the UX sweep's Clear-chat finding), but a saved set is still a real row to lose, so a bare single tap doesn't do it. */
  const [confirmDeleteSet, setConfirmDeleteSet] = useState<string | null>(null)

  const inputFor = (ref: SetRef): SetInputState => {
    const k = rowKey(ref)
    if (inputs[k]) return staleWarmup(ref, inputs[k]) && !loggedRowFor(ref) ? { ...inputs[k], weight: '' } : inputs[k]
    const existing = loggedRowFor(ref)
    if (existing) {
      // A belted set shows (and saves again) its belt: weight 0 is only how it is stored (22 Dec 2026).
      const belt = Number(existing.added_load_kg ?? 0)
      return belt > 0
        ? { weight: String(belt), reps: String(existing.reps_completed), isBodyweight: false }
        : { weight: String(existing.weight_kg), reps: String(existing.reps_completed), isBodyweight: existing.is_bodyweight }
    }
    // A value typed before a reload — the record outlives this component.
    // Checked AFTER a real logged set, which is always the truth if one
    // exists, and before the empty default.
    const draft = setDraft(draftIdFor(ref), ref.setNumber)
    if (draft) return staleWarmup(ref, draft) ? { ...draft, weight: '' } : draft
    return { weight: '', reps: '', isBodyweight: false }
  }
  /**
   * A BUILD-UP BOX STILL HOLDING A WORKING WEIGHT ONCE THE WORK HAS STARTED (30 Nov 2026, his bench: R1 kept "60" after
   * Set 1 was logged at 60). Not logged, and at or over the weight set 1 is lifted at: it is not a warm-up any more, so
   * the row shows the build-up's own number again. Only after a working set is logged, so nothing he is typing
   * disappears under him.
   */
  const staleWarmup = (ref: SetRef, held: SetInputState): boolean => {
    if (!isWarm(ref) || existingLogs.length === 0 || held.isBodyweight) return false
    const kg = parseFloat(held.weight)
    return Number.isFinite(kg) && set1Said != null && kg >= set1Said
  }

  /**
   * Last week's numbers, for a one-tap repeat. WORKING ROWS ONLY, and the
   * exclusion is load-bearing: `loadGhosts` fills from getLastSessionSets,
   * which filters warm-ups out, so a warm-up box offered a ghost would be
   * offered last week's WORKING weight — a blank tap on warm-up 1 would log
   * 95kg as a build-up. A build-up's number comes from the prescription and
   * nowhere else.
   */
  // AND NOT ON A DROP EITHER, for a second reason on top of the one above: a
  // ghost is keyed on the set NUMBER alone, so every drop of set 3 would be
  // offered set 3's weight from last week — the full working load, which is
  // the one number a drop is definitely not.
  const ghostFor = (ref: SetRef) => (ignoreLastTime || isWarm(ref) || isDrop(ref) ? undefined : ghostValues.find(g => g.set_number === ref.setNumber))
  const updateInput = (ref: SetRef, field: 'weight' | 'reps', value: string) => {
    const setNumber = ref.setNumber
    const k = rowKey(ref)
    const next = { ...inputFor(ref), [field]: value }
    setInputs(prev => ({ ...prev, [k]: next }))
    saveSetDraft(draftIdFor(ref), setNumber, next)
    if (rowErrors[k]) setRowErrors(prev => { const n = { ...prev }; delete n[k]; return n })
    // A WARNING IS ABOUT THE NUMBER IT NAMES, SO CHANGING EITHER NUMBER CLEARS IT (Marcus, 15 Nov 2026: "120 reps — is
    // that right?" stayed on screen after he typed 12). The next tap asks again if the new number is odd too.
    if (rowWarnings[k]) setRowWarnings(prev => { const n = { ...prev }; delete n[k]; return n })
    if (confirmRepsSet === k) setConfirmRepsSet(null)
    if (field === 'weight' && confirmWeightSet === k) setConfirmWeightSet(null)
  }

  const toggleBodyweight = (ref: SetRef) => {
    const k = rowKey(ref)
    const current = inputFor(ref)
    const next = { ...current, isBodyweight: !current.isBodyweight, weight: '' }
    setInputs(prev => ({ ...prev, [k]: next }))
    saveSetDraft(draftIdFor(ref), ref.setNumber, next)
    // The weight this was warning about is gone, so the warning must go with
    // it — same rule as editing the number.
    if (rowWarnings[k]) setRowWarnings(prev => { const n = { ...prev }; delete n[k]; return n })
    if (confirmWeightSet === k) setConfirmWeightSet(null)
  }

  const defaultWeightFor = (ref: SetRef): string => {
    const setNumber = ref.setNumber
    // A BUILD-UP ROW'S NUMBER COMES FROM THE PRESCRIPTION AND NOWHERE ELSE.
    // Not from the working weight, not from a ghost — the app told her to
    // pull 47.5, so leaving the box blank must log 47.5. A ramp that no longer
    // names this exercise ('stale') prescribes nothing and asks her to type it
    // rather than inventing a number.
    if (isWarm(ref)) {
      if (rampKind === 'bodyweight') return '0'
      const step = (liveRampSets ?? []).find(r => r.setNumber === setNumber)
      return step?.kg != null ? String(step.kg) : ''
    }
    // A DROP'S NUMBER COMES FROM WHAT WAS JUST LIFTED, not from the
    // prescription — the prescription describes the working set, and a drop
    // is the thing that happens after it. Blank until the row above is
    // actually logged: there is no honest number to offer before then, and a
    // blank box refuses the tick rather than inventing one.
    if (isDrop(ref)) {
      const above = rowAboveDrop(ref)
      if (!above || above.is_bodyweight || !(Number(above.weight_kg) > 0)) return ''
      return String(dropWeightFrom(Number(above.weight_kg)))
    }
    // CALIBRATION, SETS 2+: NO DEFAULT. This is the one deliberate exception
    // to "a blank box logs the prescribed number". In week one the prescribed
    // number is a guess by construction (half the estimate), and the whole
    // week exists to replace it — so a default here is the guess writing
    // itself into the ledger three times. Set 1 keeps its default: the probe
    // IS the number, and one tap is right when the guess is right.
    return workingBlankFor(ref).text
  }
  /**
   * A WORKING SET'S BLANK BOX — see blankWeightFor for the order and why (H25,
   * 10 Oct 2026: last session's 30 kg used to outrank today's plan of 24 and
   * the 24 she had just typed on the set above).
   */
  /**
   * THE NEXT SET NUDGED BY THE REPS JUST DONE (his ruling 23 Nov 2026, "1"; set-nudge.ts): on a working set whose
   * set above landed clearly outside the rep range, the carried weight moves one step. Same gate as the lift's own
   * effort question (askEffort: a loaded lift with a number, not a deload or testing week), and never on the first
   * session back from a break, whose eased weights are the point.
   */
  const nudgeFor = (ref: SetRef): SetNudge | null => {
    // NOT IN THE TESTING WEEK (the lead's review of b1575ff, reverting beta prep #1's up-only nudge): there the next
    // box waits on "How was set N?" (his 15 Nov 2026 "Ask, then fill"), and an Easy set past the range moves further
    // through that answer (probeNextKg), never by filling the box first.
    if (isWarm(ref) || isDrop(ref) || calibrationProbe) return null
    return setNudgeFor({
      setNumber: ref.setNumber,
      loggedWorkingSets: existingLogs,
      prescribedReps,
      perSetLoadKg,
      entry: catalogEntry,
      profile,
      enabled: askEffort && !ignoreLastTime && catalogEntryIsLoaded && prescriptionType !== 'time',
      noUp: noHeavierToday,
      sessionStartKg: perSetLoadKg?.[0] ?? suggestedLoadKg ?? null,
    })
  }
  const workingBlankFor = (ref: SetRef): BlankWeight => {
    const blank = plainWorkingBlankFor(ref)
    const nudge = blank.source === 'carried' ? nudgeFor(ref) : null
    return nudge ? { ...blank, text: String(nudge.kg) } : blank
  }
  const plainWorkingBlankFor = (ref: SetRef): BlankWeight => {
    const setNumber = ref.setNumber
    const probeSet = calibrationProbe && setNumber > 1
    const ghost = ghostFor(ref)
    return blankWeightFor({
      carry: carriedWeightFor(setNumber, existingLogs, perSetLoadKg),
      noCarry: probeSet,
      planKg: probeSet ? null : (perSetLoadKg?.[setNumber - 1] ?? suggestedLoadKg ?? null),
      lastTimeKg: ghost ? Number(ghost.weight_kg) : null,
      // NEVER INVENT 0 FOR A MOVEMENT THAT NEEDS A WEIGHT. Ashley, 18 Sep 2026:
      // her kettlebell swings offered a faint 0, and a blank tap would have
      // logged 0kg against a bell she had actually loaded to 24. A default is a
      // prescription, and `load-prescription.ts:12` forbids the app inventing
      // one. Zero stays where it is the honest record — a movement carrying no
      // external load, where 0kg x 12 is exactly what happened.
      fallback: probeSet || catalogEntryIsLoaded ? '' : '0',
    })
  }
  /** What the empty box SHOWS — the default where one exists, a prompt where it does not. */
  /**
   * THIS ROW HAS NO WEIGHT TO OFFER — no prescription and no last time — so a
   * blank ✓ is refused with "Enter the weight you lifted". A medicine-ball
   * warm-up is the case: the app cannot know the ball's weight, and the load
   * engine refuses to invent one.
   *
   * Deliberately blind to what has been TYPED. The app tour holds this row
   * while it waits, and treats the marker leaving as the set being saved; a
   * marker that moved as soon as somebody typed a weight would end the tour's
   * step before the set was logged. Ashley's ruling, 24 Sep 2026, from three
   * options: on these days the tour says to type the weight, then tap ✓.
   */
  /**
   * LAST SESSION, ONLY WHERE IT IS WHAT THE BOXES HOLD (H25, decided as a CSCS
   * coach, 10 Oct 2026). A row takes both of its faint numbers from ONE
   * source: today's plan (its weight and the bottom of its rep range) or, when
   * the plan carries no weight, last session's set, marked "last time" as
   * Ashley ruled on 18 Sep. Mixing the two would print last week's 11 reps
   * beside this week's 24 kg and mark half a row as history.
   */
  /**
   * What a blank reps box logs, ONE rule for the saved value, the faint number, the Log set button and the watch: a
   * working set's is blankWorkingRepsFor (set-row.ts): the top of today's range, a later set the set just done, never
   * under the range. Last time's reps are the hint under the row, not the offer.
   */
  const blankRepsFor = (ref: SetRef): string => {
    if (isWarm(ref) || isDrop(ref)) return defaultRepsFor(ref)
    const typedKg = inputFor(ref).weight
    const ghost = ghostFor(ref)
    const blank = plainWorkingBlankFor(ref)
    return blankWorkingRepsFor({ setNumber: ref.setNumber, blank, nudged: blank.source === 'carried' && !!nudgeFor(ref), typedKg: typedKg ? Number(typedKg) : null,
      loggedWorkingSets: existingLogs, lastTimeReps: ghost ? Number(ghost.reps_completed) : null, lastTimeKg: ghost ? Number(ghost.weight_kg) : null, prescribedReps, hold: noHeavierToday })
  }
  const drivingGhostFor = (ref: SetRef) => {
    const g = ghostFor(ref)
    return g && workingBlankFor(ref).source === 'last_time' ? g : undefined
  }
  const offersNoWeight = (ref: SetRef): boolean => defaultWeightFor(ref) === ''

  // NEVER "type it" (his report, 15 Nov 2026). A testing week's set 2 onwards says which set it waits on; any other
  // box with no weight to offer says "enter".
  const weightPlaceholderFor = (ref: SetRef): string => {
    const d = defaultWeightFor(ref)
    if (d !== '') return d
    if (calibrationProbe && !isWarm(ref) && !isDrop(ref) && ref.setNumber > 1) return `after set ${ref.setNumber - 1}`
    return 'enter'
  }

  /**
   * What a blank reps box logs — the BOTTOM of the prescribed range.
   *
   * The weight column has had a prescribed fallback for a while; reps did
   * not, and the asymmetry only ever bit on the ONE session where it is
   * guaranteed to bite. Ghost values come from last week, so week 1 has
   * none — and the app tour, which runs immediately after onboarding and
   * therefore only ever on week 1, says in as many words: "Leave the fields
   * blank and I'll take the prescribed numbers." Tapping the ✓ exactly as
   * instructed answered "Enter reps to log this set", and the reps box was
   * suggesting "0" — the single value handleSaveSet refuses. Found by
   * driving the real tour against the real screens (verify:tour-real).
   *
   * WAS the BOTTOM of the range, on Ashley's earlier ruling ("never record
   * more work than someone actually did"). REVERSED for a working set by his
   * 11 Dec 2026 "a ticked set counts as the prescribed reps" (the audit's L4:
   * a lift done exactly as written never earned a step, 91% of a ticker's
   * main sessions noticeably light). The top is what the box shows, so a
   * tick logs the number on screen, and a set he did not reach is typed.
   *
   * First integer, which is the bottom for every shape the generator emits —
   * "9-11" -> 9, "8" -> 8, "33-48s" -> 33, "40m" -> 40 (time and distance
   * prescriptions log in their own unit through this same column).
   *
   * Empty when there is no number to take. That is deliberate: the
   * "reps <= 0 never logs a completed set" guard below still has to fire for
   * a prescription that genuinely carries no target, which is the gap it was
   * written to close.
   */
  const defaultRepsFor = (ref: SetRef): string => {
    // The build-up's own prescribed reps (10 at the empty bar, 2 at 85%), not
    // the working range — a warm-up defaulting to the working reps would log
    // eight reps at 85% as a warm-up and read as a session she never did.
    if (isWarm(ref)) {
      const step = (rampSets ?? []).find(r => r.setNumber === ref.setNumber)
      return step ? String(step.reps) : ''
    }
    // BLANK ON A DROP, and deliberately so. The working range describes the
    // working set; a drop is taken to whatever came out, so defaulting to the
    // bottom of that range would record reps nobody did — the exact harm the
    // rule above this one exists to prevent, from the other side. With no
    // fallback the save refuses until a real number is typed.
    if (isDrop(ref)) return ''
    // THE TOP OF THE RANGE for a working set (his 11 Dec 2026 "a ticked set counts as the prescribed reps"; set-row.ts).
    return tickedRepsFor(prescribedReps)
  }

  /**
   * A calibration week's set 2 onwards with nothing typed: the save below
   * refuses it ("set 1 was the probe"), so the tick must not be offered as a
   * one-tap log either. One predicate, read by the save and by the tick's
   * data-next-weight, so the Exercise tab's button cannot promise a log the
   * save would refuse.
   */
  const probeNeedsWeight = (ref: SetRef): boolean => {
    const input = inputFor(ref)
    return !!calibrationProbe && !isWarm(ref) && !isDrop(ref) && ref.setNumber > 1
      && !input.isBodyweight && !input.weight.trim() && !drivingGhostFor(ref)
  }

  const handleSaveSet = (ref: SetRef) => {
    if (!profileId) return
    const setNumber = ref.setNumber
    const k = rowKey(ref)
    const warm = isWarm(ref)
    // A DROP IS WORKING VOLUME AND NOTHING ELSE — Ashley's ruling, 19 Sep
    // 2026, and the CSCS reading recorded with it. It counts toward the work
    // done; it is not a personal best (performed already fatigued, with no
    // rest, as the easier half of one effort) and it never re-anchors next
    // week's weight, which would drop the prescription every time somebody
    // trained harder. Each of those three is switched off below, at the call
    // site, because two of them take loose values and cannot see the row.
    const drop = isDrop(ref)
    const input = inputFor(ref)
    const ghost = drivingGhostFor(ref)

    // Reps: typed -> what the empty box shows (blankRepsFor: the set just done, else the PRESCRIBED top of the
    // range, 11 Dec 2026) -> reject with a visible row error.
    // Reps of 0 (or nothing to fall back on) is never a valid "completed"
    // signal, no matter what weight is present — closes the gap where a
    // weight-only tap silently committed "0 reps" as a done set (it fed the
    // dot ladder, progress bar, and progression engine a set that never
    // happened), and the gap where an empty-reps tap did nothing with zero
    // feedback. The prescribed step is NEW and does not reopen either: it
    // supplies a real target where one exists, and falls through to the same
    // refusal where one does not. See defaultRepsFor.
    const repsStr = input.reps || blankRepsFor(ref)
    const reps = repsStr ? parseInt(repsStr, 10) : NaN
    if (!Number.isFinite(reps) || reps <= 0) {
      setRowErrors(prev => ({ ...prev, [k]: 'Enter reps to log this set' }))
      return
    }
    if (reps > maxCountFor(prescriptionType)) {
      setRowErrors(prev => ({ ...prev, [k]: maxCountFor(prescriptionType) === MAX_REPS
        ? `Reps must be a whole number from 1 to ${MAX_REPS}`
        : 'That’s longer than three hours: check the seconds' }))
      return
    }

    // A REP COUNT NOBODY DID IS ASKED ABOUT, ONCE (his ruling 14 Nov 2026, "Ask once, then save"): 312 reps on a set of
    // 12. A second tap saves it; it never reaches the top of the range or a personal best (repsLookImpossible).
    if (maxCountFor(prescriptionType) === MAX_REPS && repsLookImpossible(reps, prescribedRepsHigh(prescribedReps), !isBodyweightCapable || !!input.weight) && confirmRepsSet !== k) {
      setRowWarnings(prev => ({ ...prev, [k]: `${reps} reps — is that right? Tap ✓ again to log it, or fix the number.` }))
      setConfirmRepsSet(k)
      return
    }

    // CALIBRATION, SETS 2+: AN EMPTY BOX IS REFUSED, NOT FILLED. Placed
    // before the bodyweight resolution below, because on a bodyweight-capable
    // lift an empty weight would otherwise resolve to "bodyweight" and be
    // logged as a set she never did. The message names the probe so the
    // refusal reads as the design, not a fault.
    if (probeNeedsWeight(ref)) {
      setRowErrors(prev => ({ ...prev, [k]: `Tap how set ${setNumber - 1} felt, or enter the weight you lifted` }))
      return
    }

    // Weight: bodyweight is always 0. Otherwise typed -> this row's blank
    // value (workingBlankFor: the set just done, today's plan, then last
    // session only when the plan has no number — H25), which is the exact
    // number already shown as the input's placeholder — leaving it blank must log what the
    // placeholder promised, never silently 0). A blank weight with no ghost
    // used to fall through to weight_kg=0, which downstream code flags as
    // malformed and drops from every summary/history view without telling
    // the user their tap didn't actually count.
    const weight = input.isBodyweight
      ? 0
      : parseFloat(input.weight || defaultWeightFor(ref)) || 0
    // A 0kg save without the BW flag produces exactly the "malformed
    // zero-weight" row every summary/history reader silently filters out —
    // the tap would look successful (rest timer starts) but the set vanishes.
    // On a bodyweight-capable movement (whose default load IS '0'), 0kg can
    // only mean bodyweight, so save it as one; on an externally-loaded lift,
    // refuse with a visible error instead of losing the set.
    const isBodyweight = input.isBodyweight || (weight === 0 && isBodyweightCapable)
    if (weight === 0 && !isBodyweight) {
      setRowErrors(prev => ({ ...prev, [k]: 'Enter the weight you lifted' }))
      return
    }
    // A WARM-UP ROW NEVER TAKES A WORKING SET'S WEIGHT (30 Nov 2026, his bench: warm-up 1 held 60 kg, his set 1).
    // A build-up set at the working weight IS a working set (CSCS): logged as a warm-up it would never count, never
    // reach his progress, and leave Set 1 to be done again. Refused, saying where it belongs.
    if (warmupTickRefused({ warm, isBodyweight, kg: weight, set1SaidKg: set1Said, testingWeek: !!calibration })) {
      setRowErrors(prev => ({ ...prev, [k]: warmupAtWorkingWeight(weight, set1Said as number) }))
      return
    }

    // IS THIS A WEIGHT SHE ACTUALLY LIFTED?
    //
    // Ashley, 8 Sep 2026, choosing between four options: warn, and let a
    // second tap log it. So this is two rules, not one — see
    // set-plausibility.ts for both, and for why the warning is narrow.
    //
    // Placed AFTER the bodyweight resolution above so the number judged is
    // the one that would be stored, and skipped entirely for a bodyweight
    // row, which has no weight to be wrong about. The store applies the
    // absolute bound again on its own (saveSet), so a caller that never
    // reaches this screen is still covered; this half exists because only the
    // screen can ask "did you mean that?" and wait for the answer.
    if (!isBodyweight) {
      const plausibility = checkLoggedSetWeight({ weightKg: weight, entry: catalogEntry, profile })
      if (plausibility.verdict === 'impossible') {
        setRowErrors(prev => ({ ...prev, [k]: plausibility.message }))
        return
      }
      if (plausibility.verdict === 'above_ceiling' && confirmWeightSet !== k) {
        setRowWarnings(prev => ({ ...prev, [k]: `${plausibility.message} Tap ✓ again to log it anyway.` }))
        // Never both at once: red says the set was refused, amber says it is
        // waiting on her. A row showing the two together is telling her two
        // different things about the same tap.
        if (rowErrors[k]) setRowErrors(prev => { const next = { ...prev }; delete next[k]; return next })
        setConfirmWeightSet(k)
        return
      }
      // FAR FROM TODAY'S OWN NUMBER (22 Dec 2026): a working set he typed a weight on, asked once as an odd rep count is.
      const odd = !warm && !drop && input.weight && confirmWeightSet !== k
        ? typedWeightQuestion({
          typedKg: weight, exerciseName, added: takesAddedLoad,
          todaysKg: perSetLoadKg?.[setNumber - 1] ?? suggestedLoadKg ?? null,
          loggedTodayKg: existingLogs.filter(l => l.set_number !== setNumber).map(l => Number(l.added_load_kg ?? 0) || Number(l.weight_kg)),
        })
        : null
      if (odd) {
        setRowWarnings(prev => ({ ...prev, [k]: odd }))
        if (rowErrors[k]) setRowErrors(prev => { const next = { ...prev }; delete next[k]; return next })
        setConfirmWeightSet(k)
        return
      }
    }
    setConfirmWeightSet(null)
    setConfirmRepsSet(null)
    if (rowWarnings[k]) {
      setRowWarnings(prev => { const next = { ...prev }; delete next[k]; return next })
    }

    // A weighted pull-up is bodyweight PLUS a belt: the base is always
    // bodyweight, and the typed figure is what was added. Splitting it here
    // rather than downstream keeps every existing reader
    // (isMalformedZeroWeight, maxWorkingWeight, ghosts, the PR cache) seeing
    // exactly the row shape it has always seen.
    const addedLoadKg = takesAddedLoad && weight > 0 ? weight : null
    const storedWeightKg = addedLoadKg != null ? 0 : weight
    const storedIsBodyweight = addedLoadKg != null ? true : isBodyweight
    // ON THE ROW KEY, NOT THE BARE NUMBER. Both of these were left behind when
    // rows became a kind AND a number, and neither the compiler nor a source
    // gate could see it: rowErrors and inputs are string-keyed records, so a
    // number indexes them happily and writes "2" beside "w2" and "s2". The
    // error cleared a key nothing reads, and the just-logged values were
    // filed where inputFor() never looks.
    if (rowErrors[k]) {
      setRowErrors(prev => { const next = { ...prev }; delete next[k]; return next })
    }

    setInputs(prev => ({ ...prev, [k]: { weight: isBodyweight ? '' : String(weight), reps: String(reps), isBodyweight } }))


    // Local-first: the set is persisted (and the check turns green) the
    // moment this returns — even in airplane mode.
    logSet({
      userId: profileId,
      date: today,
      weekNumber: liveWeek,
      day: dayName,
      exerciseId,
      exerciseName,
      setNumber,
      weightKg: storedWeightKg,
      repsCompleted: reps,
      unit: prescriptionUnit(prescriptionType),
      isBodyweight: storedIsBodyweight,
      addedLoadKg,
      // THE WHOLE POINT. The column, the natural key and twelve readers have
      // been waiting for this since the day they were written; nothing in the
      // app had ever been able to set it, so every build-up she logged was
      // filed as a working set and froze her weight.
      isWarmup: warm,
      // 0 for a set, 1+ for its drops. Part of the store's natural key and
      // the database's unique constraint, so a drop that arrives without it
      // does not sit beside its parent — it overwrites it.
      dropIndex: ref.dropIndex ?? 0,
    })

    // The typed value has become a real row. Leaving the draft behind would
    // resurrect it over the logged set on the next reload — inputFor checks
    // logged sets first, so it would not overwrite anything, but a stale
    // draft on a later set number would reappear as if freshly typed.
    clearSetDrafts(draftIdFor(ref))

    // Both PR paths read the STORED row, deliberately: checkForPR here and
    // getTopPRSet (the row's badge) must agree, and passing the raw typed figure to one
    // and the stored 0 to the other would make the badge and the check
    // disagree inside one function.
    //
    // THE COMMENT THAT STOOD HERE CLAIMED a weighted pull-up kept "exactly
    // today's behaviour (bodyweight, PR by reps)". There was no PR by reps —
    // checkForPR opened with `if (weight <= 0) return null`, so a bodyweight
    // set produced nothing at all. The comment described a design choice and
    // the code did nothing, and reading the comment was enough to stop
    // anyone checking. Both are real now, and which one applies is decided
    // by prMetricFor rather than restated here.
    // A BUILD-UP SET IS NOT A PERSONAL BEST, and the check has to be HERE as
    // well as in toSessionSets: checkForPR takes loose values, not a row, so
    // the structural filter downstream cannot see this call. Without it a
    // 20kg opener on a new exercise fires the trophy and the two-second
    // animation, and the DB-derived cache then quietly drops it on the next
    // refresh — a flicker, which is harder to notice and harder to report
    // than a wrong record that stays put.
    // NOT A LIFTING RECORD ON A TIMED, DISTANCE OR INTERVAL SET (runs 3-4,
    // M42, decided as a CSCS coach): the record engine counts reps, so a
    // 35-second plank after a 33 became "most reps 35". A hold is progressed
    // by time and a carry by distance; neither is a lifting record, and a
    // record in the wrong unit is worse than none.
    const countedInReps = (prescriptionType ?? 'reps') === 'reps'
    const pr = warm || drop || !countedInReps ? null : checkForPR(profileId, exerciseName, {
      weightKg: storedWeightKg,
      reps,
      isBodyweight: storedIsBodyweight,
      addedLoadKg,
    }, today)
    if (pr) {
      setAnimatingPr(true)
      setTimeout(() => setAnimatingPr(false), 2000)
    }
    // THE REST TIMER AND THE SAME-SESSION TOAST BELONG TO WORKING SETS. A
    // build-up is followed by the next build-up, not by two minutes; and the
    // "you earned a bump" check reads today's working sets, which a warm-up
    // is not one of.
    // AND NO REST TIMER AFTER A DROP — "drop · no rest" is what the header
    // says, and starting a two-minute clock would contradict the screen.
    if (!warm && !drop && onSetCompleted && prescribedReps) {
      onSetCompleted(exerciseName, setNumber, weight, reps, restTime || '60s', totalSets, prescribedReps, tier)
    }
    // EXCEPT THE LAST WARM-UP (24 Nov 2026, his "build it"): the next thing is Set 1, so a short rest counting down to
    // it, sized in warmup-rest.ts. Reported as "set 0", so the rest's next set is Set 1.
    // AND EVERY EARLIER WARM-UP (3 Dec 2026, his "warm up sets don't start a rest timer"): a short rest growing with the
    // ramp up to the last one's (warmup-rest.ts restBetweenWarmupsSeconds), on the warm-up's own label, so it sits
    // under the row just ticked and leads into the next warm-up, never into a working set.
    if (warm && onSetCompleted && prescribedReps && lastWarmupRowIndex >= 0) {
      const lastSeconds = restAfterWarmupSeconds({
        isLastWarmup: true,
        workingSetsLogged: existingLogs.length,
        workingRestSeconds: restTime ? parseRestSeconds(restTime) : 0,
        isMainLift: tier === 'tier_1_primary',
        repsHigh: prescribedRepsHigh(prescribedReps),
      })
      const warmRows = rowRefs.filter(isWarm)
      const index = warmRows.findIndex(r => rowKey(r) === k)
      const seconds = restBetweenWarmupsSeconds({ index, count: warmRows.length, lastSeconds, workingSetsLogged: existingLogs.length })
      if (seconds > 0 && rowKey(rowRefs[lastWarmupRowIndex]) === k) onSetCompleted(exerciseName, 0, weight, reps, `${seconds}s`, totalSets, prescribedReps, tier)
      else if (seconds > 0) onSetCompleted(warmupRestLabel(exerciseName), setNumber, weight, reps, `${seconds}s`, setNumber + 1, prescribedReps, tier)
    }
  }

  // THE HOLD'S END LOGS THE SET (his live session 4 Dec 2026): the seconds into the box, then the row's own save,
  // once the box has taken them (the save reads the inputs of the render after).
  // ONE TARGET ON BOTH (the lead's review M2): the row's next value, the number its tick would save and the watch is
  // sent (the box as typed, else the blank the row offers), else the plan's low end.
  const holdSecondsFor = (ref: SetRef, typed: string | undefined): number => {
    const n = Number(typed || blankRepsFor(ref))
    return n > 0 ? Math.round(n) : holdTarget(prescribedReps)
  }
  const saveSetRef = useRef(handleSaveSet)
  saveSetRef.current = handleSaveSet
  const finishHold = (ref: SetRef, held: number) => {
    setHoldTimer(null)
    holdPhaseSeen.current = null
    if (held <= 0) return
    updateInput(ref, 'reps', String(held))
    setTimeout(() => saveSetRef.current(ref), 150)
  }
  useEffect(() => {
    if (!holdTimer || !holdNow) return
    const seen = holdPhaseSeen.current
    // A buzz as each hold starts and as it ends, where the phone can.
    if (seen !== null && seen !== `${holdNow.phase}${holdNow.side}` && holdNow.phase !== 'ready') {
      try { navigator.vibrate?.(holdNow.phase === 'done' ? [400, 150, 400, 150, 400] : [300]) } catch { /* no vibration here */ }
    }
    holdPhaseSeen.current = `${holdNow.phase}${holdNow.side}`
    if (holdNow.phase === 'done') finishHold(holdTimer.ref, holdNow.held)
  })

  const handleDeleteSet = (ref: SetRef) => {
    if (!profileId) return
    const k = rowKey(ref)
    if (confirmDeleteSet !== k) {
      setConfirmDeleteSet(k)
      setTimeout(() => setConfirmDeleteSet(prev => (prev === k ? null : prev)), 3000)
      return
    }
    setConfirmDeleteSet(null)
    // THE ROW'S OWN KIND. Warm-up 2 and working 2 are different rows in the
    // store's natural key, so deleting one with the other's kind tombstones
    // the wrong set — which is what every caller of this function did until
    // the parameter was made required.
    deleteSet({ userId: profileId, date: today, exerciseId, setNumber: ref.setNumber, isWarmup: isWarm(ref), dropIndex: ref.dropIndex ?? 0 })
    // UNTICKING A SET CANCELS ITS REST (Exercise 2a): the rest under set 2 is
    // the wait before set 3, and with set 2 gone there is nothing to wait for.
    if (!isWarm(ref) && !isDrop(ref) && restBelongsToSet(rest, exerciseName, ref.setNumber)) dismissRest()
    // deleteSet is the raw store function — refresh() is what makes the row
    // (and every other surface reading activeSession.logs) actually update.
    refresh()
    setInputs(prev => { const next = { ...prev }; delete next[k]; return next })
  }

  /** '+ Add warm-up' — an extra build-up step beyond the prescribed ones. */
  const handleAddWarmupSet = () => {
    const next = (warmupRowNumbers.length > 0 ? Math.max(...warmupRowNumbers) : 0) + 1
    setExtraSets(`${exerciseId}#warmup`, [...extraWarmupNumbers, next])
  }

  /**
   * "+ Add a drop" — one more continuation row under the set just logged.
   *
   * Never pre-drawn, because nothing prescribed it (see the derivation
   * above). The row appears only where somebody asked for it, which also
   * means the grid never shows an empty drop box to a person who does not
   * use them.
   */
  const handleAddDrop = (setNumber: number) => {
    const drawn = extraSetsFor(dropExtrasKey(setNumber))
    const existing = dropIndicesFor(setNumber)
    const next = (existing.length ? Math.max(...existing) : 0) + 1
    setExtraSets(dropExtrasKey(setNumber), [...drawn, next])
  }

  const handleAddExtraSet = () => {
    const next = nextExtraSetNumber(totalSets, loggedSetNumbers, extraSetNumbers)
    setExtraSets(exerciseId, [...extraSetNumbers, next])
  }

  const logColumnLabel = prescriptionType
    ? getRepsColumnLabel(prescribedReps ?? '', prescriptionType)
    : 'Reps'

  // THE FOLDED RAMP (Exercise 2a): one row says how far the build-up is, and
  // tapping it shows the build-up rows themselves. Its summary reads the same
  // logs and the same prescription the rows do.
  const hasFold = !!onToggleRamp && warmupRowNumbers.length > 0
  const rampDone = warmupRowNumbers.filter(n => warmupLogs.some(l => l.set_number === n)).length
  // OPEN WHILE A BUILD-UP ROW IS STILL TO DO, folded once every one is in, and
  // her own choice after that. Counted off THIS grid's rows, so a warm-up she
  // has just added (and not logged) opens the fold rather than vanishing in it.
  const rampOpen = rampChoice ?? rampDone < warmupRowNumbers.length
  const showWarm = !hasFold || rampOpen
  const rampKgs = (liveRampSets ?? []).map(r => r.kg).filter((kg): kg is number => kg != null)
  const rampSummary = rampDone >= warmupRowNumbers.length
    ? `${warmupRowNumbers.length} of ${warmupRowNumbers.length} done`
    : `${rampDone} of ${warmupRowNumbers.length}${rampKgs.length > 1 && rampKind === 'kg' ? ` · ${rampKgs[0]} → ${rampKgs[rampKgs.length - 1]} kg` : ''}`
  /** The set to do next — the one row whose tick glows. Drops are offered from their parent, never as "next". */
  const activeRow = rowRefs.find(r => (showWarm || !isWarm(r)) && !isDrop(r) && !loggedRowFor(r))
  /** The last row belonging to working set n (its drops included): where its rest sits. */
  const lastRowOfSet = (n: number) => rowRefs.reduce((last, r, i) => (r.kind === 'working' && r.setNumber === n ? i : last), -1)
  // THE COLUMN LABELS ONLY WHERE THEY SAY SOMETHING THE BOXES DO NOT (2a draws
  // none): a weight that is per hand or one side, or a column that logs
  // seconds or metres rather than reps. A number never reaches a screen
  // without its unit.
  const unitQualifier = loadUnitLabel && loadUnitLabel !== 'kg' ? loadUnitLabel.replace(/^kg\s*/, '') : null
  // TODAY'S CARD (Exercise Week X1b, 12 Nov 2026): set · weight · reps · a 44px tick, and the three column names always
  // said. Off the card (Additional Work) the older grid, with the implement's mark and the bodyweight switch beside it.
  const onCard = !!onToggleRamp
  const showColumnLabels = onCard || !!unitQualifier || logColumnLabel !== 'Reps'
  // THE WEIGHT TAKES MORE OF THE ROW THAN THE REPS (22 Dec 2026): "102.5" read "102." on a 360-wide phone. The reps
  // column is in rem, so it grows with the phone's text.
  // WITH LARGE TEXT the reps column gives up its unit (the heading says it) and the tick stays 44 px, and the weight takes
  // what they leave (23 Dec 2026): its box was 82 px, half of it the plate button's reach, so a tap on the number opened the
  // plates and "72.5" read "72.".
  const GRID = onCard
    ? 'grid grid-cols-[22px_minmax(0,1fr)_minmax(4.75rem,.72fr)_50px] @max-[16.5rem]/sets:grid-cols-[18px_minmax(0,1fr)_3rem_44px] gap-x-2 @max-[16.5rem]/sets:gap-x-1.5 gap-y-2 items-center'
    : 'grid grid-cols-[24px_minmax(80px,1fr)_28px_56px_auto] gap-1.5 items-center'
  // ONE PLATE CALCULATOR BUTTON A LIFT, UNDER ITS SETS (his comments on the design, 2 Jan 2027: "only when a user wants to
  // open it", then "add the plate calculator button"). It opens on the weight of the set to do next. It was a small disc in
  // every weight box. Not on a cable — the pin is the weight (takesPlateCalculator) — and not where no handler is threaded.
  // Off today's card (Additional Work) the box keeps its disc.
  const plateLift = !!onOpenPlateCalc && takesPlateCalculator(catalogEntry)
  const plateButton = plateLift && !onCard
  const addWarmupButton = (
    <button
      type="button"
      className="hit-slop-44 mt-0.5 flex min-h-8 items-center gap-1.5 px-0.5 text-[0.75rem] text-[color:var(--ramp-label)]"
      onClick={handleAddWarmupSet}
      data-testid="add-warmup-set"
    >
      <Plus className="size-3" aria-hidden />
      Add warm-up
    </button>
  )

  // ONE TAP FOR THE WHOLE BUILD-UP (2 Nov 2026, Ashley's ruling "One tap for all", UX item 6): a main lift's warm-up
  // rows each took a tap. This logs every one still open, as written, through the same save each tick uses; the boxes
  // stay, so any of them can still be changed or typed first. Only while two or more are open and on screen.
  const openWarmups = rowRefs.filter(r => isWarm(r) && !loggedRowFor(r))
  const logAllWarmupsButton = showWarm && openWarmups.length >= 2 && profileId ? (
    <button
      type="button"
      className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-[10px] text-[0.8125rem] font-semibold text-[color:var(--ramp-label)]"
      style={{ boxShadow: 'inset 0 0 0 1.5px var(--ramp-rail)' }}
      onClick={() => openWarmups.forEach(handleSaveSet)}
      data-testid="log-all-warmups"
    >
      <Check className="size-3.5" strokeWidth={3} aria-hidden />
      Log all {openWarmups.length} warm-ups
    </button>
  ) : null

  return (
    <div className={`pb-1 space-y-1 ${onCard ? '@container/sets' : ''}`}>
      {hasFold && (
        <button
          type="button"
          onClick={() => onToggleRamp?.(!rampOpen)}
          aria-expanded={rampOpen}
          data-testid="warmup-caption"
          data-ramp-toggle={rampOpen ? 'open' : 'closed'}
          className="flex min-h-11 w-full items-center gap-2 border-b border-[color:var(--hairline)] px-0.5 text-left"
        >
          <span
            aria-hidden
            className="flex size-5 shrink-0 items-center justify-center rounded-full"
            style={rampDone >= warmupRowNumbers.length
              ? { background: 'var(--ramp-button)', color: 'var(--ramp-on)' }
              : { boxShadow: 'inset 0 0 0 1.5px var(--ramp-rail)', color: 'var(--ramp-label)' }}
          >
            <Check className="size-[11px]" strokeWidth={3} />
          </span>
          {/* "WARM-UP 2 of 2 done · not counted" (Exercise Week X1b): the build-up, in his word for it. */}
          <span className="whitespace-nowrap text-[0.9375rem] font-semibold">Warm-up</span>
          <span className="min-w-0 flex-1 truncate text-right text-[0.8125rem] text-muted-foreground" data-testid="ramp-summary">{rampSummary}</span>
          <span className="whitespace-nowrap text-[0.625rem] text-muted-foreground">not counted</span>
          <ChevronDown aria-hidden className={`size-[13px] shrink-0 text-muted-foreground transition-transform duration-150 ${rampOpen ? 'rotate-180' : ''}`} />
        </button>
      )}
      {logAllWarmupsButton}
      {showColumnLabels && (
        <div className={`${GRID} px-0.5 ${onCard ? 'text-[0.75rem] font-medium' : 'text-[0.625rem]'} text-muted-foreground`} data-testid="set-columns">
          <span className={onCard ? '@max-[16.5rem]/sets:invisible' : undefined}>{onCard ? 'Set' : ''}</span>
          {/* Where the box is too narrow for its "kg", the heading over it says it: same width, same rule. */}
          <span className={onCard ? '@container text-base' : undefined}>
            <span className={onCard ? 'block text-[0.75rem]' : undefined}>
            {loadIsEstimate ? 'Log weight' : 'Weight'}
            {onCard && <span className={isBodyweightCapable ? '@min-[7.1em]:hidden' : '@min-[5.8em]:hidden'}> · kg</span>}
            {unitQualifier && <span className="text-muted-foreground/70"> · {unitQualifier}</span>}
            </span>
          </span>
          {!onCard && <span />}
          <span>{logColumnLabel}</span>
          <span />
        </div>
      )}
      {rowRefs.map((ref, rowIndex) => {
        const setNumber = ref.setNumber
        const k = rowKey(ref)
        const warm = isWarm(ref)
        const drop = isDrop(ref)
        const isSaved = !!loggedRowFor(ref)
        // WHERE THE ROW STANDS WITH THE SERVER (H20, 9 Oct 2026). `failed` is
        // a set the server refused: it stays on the grid — it used to leave
        // it — but it does not wear the mint "saved" tint, and its tick is
        // not announced as saved. `waiting` is held on this phone and sends
        // itself; it keeps the tint, because held is what it is.
        const sync = loggedRowFor(ref)?.syncStatus
        const didNotSave = sync === 'failed'
        const input = inputFor(ref)
        const isBW = input.isBodyweight
        /** Logged, then a box changed and not ticked again: the row is no longer "done" until he ticks it. */
        const kept = loggedRowFor(ref)
        const edited = !!kept && (isBW !== !!(kept.is_bodyweight && !Number(kept.added_load_kg ?? 0)) || Number(input.reps) !== Number(kept.reps_completed)
          || (!isBW && Number(input.weight) !== (Number(kept.added_load_kg ?? 0) || Number(kept.weight_kg))))
        const isPRSet = topPrRow === k
        const ghost = drivingGhostFor(ref)
        // The caption sits above the FIRST row of each block rather than
        // wrapping them, so both blocks stay inside one grid and the weight
        // column runs unbroken down the card.
        // THE GROUP HEADER, not a caption — Ashley's handoff, 19 Sep 2026.
        // Two halves: what the group IS on the left, what it COSTS on the
        // right. The right half is why the row label could shorten from
        // "Warm-up 1" to "R1" without losing anything: "not counted" now says
        // on the group what the long label used to say on every row.
        //
        // It sits above the first row of each block rather than wrapping it,
        // so both blocks stay inside one grid and the weight column runs
        // unbroken down the card — the layout half of her 17 Sep ruling.
        // NO RAIL ON TODAY'S CARD (Exercise 2a): the ramp has its own folded row
        // there, so the colour of the label and the tick says what a row counts
        // as. Additional Work keeps the rails it has.
        const railed = !insideSuperset && !onToggleRamp
        const startsWorking = warm === false && !drop && (onToggleRamp
          ? !rowRefs.slice(0, rowIndex).some(r => r.kind === 'working')
          : rowIndex > 0 && rowRefs[rowIndex - 1].kind === 'warmup')
        const groupHead = rowIndex === 0 && warm && !hasFold
          ? { left: 'Warm-up', right: 'not counted' }
          : startsWorking
            ? (onToggleRamp
              // The card's own header already says "3 × 6 · 72.5 kg · rest 120s".
              // THE RIGHT HALF IS THE COUNT, NOT "saved" (2a draws "saved"): a set
              // can be waiting to send, and on a dead connection the app may not
              // know what is logged at all (H20) — loggedCountLabel says which.
              ? { left: isPrep ? 'Sets' : 'Working sets', right: loggedCountLabel(existingLogs.length, { known: setsKnown, loading: loadState === 'loading' }) }
              : { left: `Working sets · ${totalSets} × ${prescribedReps ?? ''}`.trim().replace(/ ×\s*$/, ''), right: restTime ? `saved · rest ${restTime}` : 'saved' })
            : null
        // THE DROP HEADER, above the FIRST drop of a set only — a second one
        // between 3·1 and 3·2 would be announcing the same thing twice about
        // one continuous effort. "No rest" is not decoration: it is the whole
        // difference between a drop and another set.
        const startsDrops = drop && rowIndex > 0 && !isDrop(rowRefs[rowIndex - 1])
        // The one "add a drop" link: under the last row of the last logged
        // set, and only once that row is actually saved. AND ONLY ON A SET
        // COUNTED IN REPS (M42): a plank or a carry has no drop.
        const showAddDrop = rowIndex === lastRowIndexOfLastLoggedSet && isSaved && (prescriptionType ?? 'reps') === 'reps'
        const padClass = railed
          ? (drop ? 'pl-5 pr-1' : 'pl-2 pr-1')
          : (drop ? 'pl-4 pr-0.5' : 'px-0.5')
        const isActive = !!activeRow && rowKey(activeRow) === k
        // THE REST SITS UNDER THE SET IT FOLLOWS (Exercise 2a) — after that
        // set's drops, never after the last set. One engine, read here.
        const restHere = warm
          // The rest before Set 1 sits under the last warm-up (warmup-rest.ts); an earlier warm-up's under its own row.
          ? (rowIndex === lastWarmupRowIndex ? restBelongsToSet(rest, exerciseName, 0) : restBelongsToSet(rest, warmupRestLabel(exerciseName), setNumber))
          : rowIndex === lastRowOfSet(setNumber) && restBelongsToSet(rest, exerciseName, setNumber)
        if (warm && !showWarm) return null

        return (
          <React.Fragment key={k}>
          {startsDrops && (
            <div className="flex items-baseline gap-2 pl-5 pr-1 pt-1" data-testid="drop-caption">
              <span className="text-[0.625rem] uppercase tracking-[.12em] whitespace-nowrap text-primary-text">
                Drop · no rest
              </span>
            </div>
          )}
          {groupHead && (
            <div
              className={`flex items-baseline justify-between gap-2 ${onToggleRamp ? 'px-0.5' : 'pl-2.5 pr-1'} ${rowIndex === 0 ? '' : 'pt-3'}`}
              data-testid={warm ? 'warmup-caption' : 'working-caption'}
            >
              <span className={`${onCard ? 'text-[0.8125rem]' : 'text-[0.625rem] uppercase tracking-[.12em]'} font-semibold whitespace-nowrap ${warm ? 'text-[color:var(--ramp-label)]' : 'text-primary-text glow-mint'}`}>
                {groupHead.left}
              </span>
              <span className={`${onCard ? 'text-[0.75rem]' : 'text-[0.625rem]'} text-muted-foreground whitespace-nowrap`} data-testid={onToggleRamp && !warm ? 'logged-count' : undefined}>{groupHead.right}</span>
            </div>
          )}
          {/* THE REST BEFORE SET 1, WHEN THE WARM-UPS HAVE FOLDED AWAY (24 Nov 2026): ticking the last warm-up closes the
              build-up, so its rest is drawn here, above Set 1, rather than inside a fold nobody can see. */}
          {!warm && !drop && !showWarm && lastWarmupRowIndex >= 0 && rowIndex === lastWarmupRowIndex + 1 && restBelongsToSet(rest, exerciseName, 0) && <InlineRest />}
          {/* THE TESTING WEEK ASKS, THEN FILLS — his ruling 15 Nov 2026, "Ask, then fill", over clearer words only and
              over copying set 1 down (docs/plans/test-week-ask-then-fill.md). Only in a testing week, only on an
              unlogged working set whose set above is logged: "How was set 1 at 25 kg?" Easy / About right / Hard,
              and the tap puts the next weight in this box (still editable, still one tick to log). Drawn ABOVE the row it
              fills, so it reads in order: set 1, how was it, set 2. The weight comes
              from the set above as LOGGED, never the prescription, which is the guess being replaced; probeNextKg
              snaps it to the implement and holds it at a stated kit limit. It replaced "same · +2.5 · +5" buttons
              that left the maths to him. NOT ON A BUILD-UP ROW: those have their number from the prescription. */}
          {calibrationProbe && !warm && !drop && setNumber > 1 && !isSaved && (() => {
            const prev = existingLogs.find(l => l.set_number === setNumber - 1)
            if (!prev || prev.is_bodyweight || !(Number(prev.weight_kg) > 0)) return null
            const base = Number(prev.weight_kg)
            // What the set above did against today's range: an Easy set past the range moves further (probeNextKg).
            const probeDone = { reps: Number(prev.reps_completed) || 0, range: repRange(prescribedReps) }
            const tooMuch = tooMuchTodayKg(existingLogs.filter(l => l.set_number < setNumber), base, probeDone.range?.[0])
            const chosen = probeFeel[k]
            const answers: { feel: 'easy' | 'right' | 'hard'; label: string; hint: string }[] = [
              { feel: 'easy', label: 'Easy', hint: '5 or more reps left' },
              { feel: 'right', label: 'About right', hint: '3 or 4 reps left' },
              { feel: 'hard', label: 'Hard', hint: '2 or fewer left' },
            ]
            return (
              <div className="flex flex-col gap-1 px-1 pt-1" data-testid="probe-feel">
                <span className="text-xs text-foreground">How was set {setNumber - 1} at {base} kg?</span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {answers.map(a => {
                    const kg = probeNextKg(base, a.feel, catalogEntry, profile, probeDone, noHeavierToday, tooMuch)
                    return (
                      <button
                        key={a.feel}
                        type="button"
                        data-feel={a.feel}
                        data-next-kg={kg}
                        aria-pressed={chosen === a.feel}
                        className={`min-h-[44px] rounded-full border px-3 text-xs ${chosen === a.feel ? 'border-primary bg-primary/20 text-primary-text' : 'border-primary/50 text-foreground'}`}
                        onClick={() => {
                          setProbeFeel(p => ({ ...p, [k]: a.feel }))
                          updateInput(ref, 'weight', String(kg))
                          // THE ANSWER IS KEPT ON THE SET IT IS ABOUT (24 Nov 2026): the testing week reads it to set
                          // next week's weight in both directions (calibration-anchor.ts). It had lived on screen only.
                          if (profileId) logSet({
                            userId: profileId, date: today, weekNumber: liveWeek, day: dayName, exerciseId, exerciseName,
                            setNumber: prev.set_number, weightKg: prev.weight_kg, repsCompleted: prev.reps_completed,
                            unit: prev.unit, isBodyweight: prev.is_bodyweight, addedLoadKg: prev.added_load_kg ?? null,
                            isWarmup: false, dropIndex: 0, rpe: PROBE_RPE[a.feel],
                          })
                        }}
                        aria-label={`${a.label}, ${a.hint}: set ${setNumber} at ${kg} kg`}
                      >
                        {a.label}
                      </button>
                    )
                  })}
                </div>
                {chosen && (
                  <span className="text-[0.6875rem] text-muted-foreground" data-testid="probe-feel-result">
                    {chosen === 'easy' && noHeavierToday
                      ? `No heavier today: set ${setNumber} at ${base} kg, add a couple of reps.`
                      : chosen === 'easy' && tooMuch != null && probeNextKg(base, 'easy', catalogEntry, profile, probeDone, noHeavierToday, tooMuch) === base
                      ? `${tooMuch} kg was too much today: set ${setNumber} at ${base} kg, add a couple of reps.`
                      : chosen === 'easy' && probeNextKg(base, 'easy', catalogEntry, profile, probeDone, noHeavierToday, tooMuch) === base
                      ? `That's the heaviest you have: set ${setNumber} at ${base} kg, add a couple of reps.`
                      : chosen === 'easy' ? `Set ${setNumber}: go up to ${probeNextKg(base, 'easy', catalogEntry, profile, probeDone, noHeavierToday, tooMuch)} kg.`
                      : chosen === 'right' ? `Set ${setNumber}: stay at ${base} kg. That's your weight.`
                      : probeNextKg(base, 'hard', catalogEntry, profile, probeDone) === base ? `Set ${setNumber}: same ${base} kg. A rep or two fewer is fine.`
                      : `Set ${setNumber}: come down to ${probeNextKg(base, 'hard', catalogEntry, profile, probeDone)} kg.`}
                  </span>
                )}
              </div>
            )
          })()}
          <div
            data-testid={warm ? 'warmup-row' : drop ? 'drop-row' : 'working-row'}
            data-sync={isSaved ? (sync ?? 'saved') : undefined}
            // Done, to do now, still to come, refused by the server, or changed since it was logged: what the card draws by (set-box).
            // Only a set that is saved (or held to send itself) AND still says what was saved is "done".
            data-row-state={onCard ? (didNotSave ? 'failed' : edited ? 'edited' : isSaved ? 'done' : isActive ? 'now' : 'next') : undefined}
            data-row-warm={onCard && warm ? '' : undefined}
            // THE TOUR'S TARGET IS THE WHOLE ROW when the weight must be typed:
            // the tour blocks every tap outside its spotlight, so a spotlight
            // on the ✓ alone would ask for a weight it will not let anyone
            // type. See offersNoWeight; the ✓ below carries it otherwise.
            data-tour={!isSaved && offersNoWeight(ref) ? 'setrow' : undefined}
            data-needs-weight={!isSaved && offersNoWeight(ref) ? 'true' : undefined}
            // A RAIL MEANS GROUPING, A COLOUR MEANS WHAT A SET COUNTS AS. Off
            // the card (Additional Work) the rail is still drawn per row; a drop
            // keeps the working rail, because it belongs with the working sets.
            style={railed ? { borderLeft: `2px solid ${warm ? 'var(--ramp-rail)' : 'color-mix(in srgb, var(--primary) 55%, transparent)'}` } : undefined}
            className={`${GRID} rounded-r-[8px] py-0.5 transition-colors ${drop ? 'relative' : ''} ${padClass} ${
              isSaved ? (didNotSave ? 'bg-[color:var(--role-warn-bg)]' : railed ? (warm ? 'bg-[color:var(--ramp)]/10' : 'bg-primary/10') : '') : ''
            }`}
          >
            {/* The tether — an elbow from the row above into this one, so a
                drop reads as hanging off its set. Decorative; a screen reader
                gets the same fact from the row's spoken name. */}
            {drop && (
              <span
                aria-hidden
                className="pointer-events-none absolute left-1.5 top-0 h-1/2 w-[9px] rounded-bl-[6px] border-b-2 border-l-2"
                style={{ borderColor: 'color-mix(in srgb, var(--primary) 30%, transparent)' }}
              />
            )}
            {/* THE KIND IS IN THE LABEL, NOT ONLY IN THE DATA: R1 on screen,
                "Warm-up 1" out loud (setLabel/setLabelLong). Violet says what
                the row COUNTS AS; mint marks the set to do next. */}
            <span className={`font-mono ${onCard ? 'text-[1rem] @max-[16.5rem]/sets:text-[0.8125rem] font-bold' : 'text-[0.6875rem] font-medium'} ${warm ? 'text-[color:var(--ramp-label)]' : (isActive || (isSaved && (railed || onCard)) ? 'text-primary-text' : 'text-muted-foreground')}`}>
              {setLabel(ref)}
            </span>
            {/* h-11 is 44px, Ashley's 9 Sep ruling. `max` is a hint the browser
                does not enforce — checkLoggedSetWeight in handleSaveSet is the
                rule. The plate button sits inside the box on its right. */}
            {/* A BAND HAS NO KILOGRAMS (the lead's QA walker Q3, R5, 11 Dec 2026): Band Lat Pulldown drew "0 kg [BW]", a weight
                box asking for a number no band carries. The cell says what the resistance is; the set logs its reps. */}
            {bandOnly ? (
              <div className={`flex items-center px-3 text-muted-foreground ${onCard ? 'set-box justify-center text-sm' : 'h-11 rounded-[8px] bg-[color:var(--surface-raised)] text-xs'}`} data-testid="band-cell">Band</div>
            ) : (
            // A narrow box (a small phone, or large text) drops its "kg" first, never a digit; on a belt lift the BW
            // switch steps aside once a weight is typed, and clearing the box brings it back.
            <div className={`relative min-w-0 ${onCard ? '@container text-base' : ''}`}>
              <Input
                id={`setgrid-weight-${exerciseId}-${k}`}
                data-set-box=""
                type="number"
                min="0"
                max={MAX_LOGGABLE_SET_KG}
                step="0.5"
                // THE BOX'S SPOKEN NAME (QA walker Q4, 12 Dec 2026): a box with no label is announced as its placeholder
                // ("enter", "after set 1"); the lift, the set and the unit are what a screen reader needs.
                aria-label={`${exerciseName} ${setLabelLong(ref).toLowerCase()} weight in kg`}
                placeholder={isBW ? 'BW' : weightPlaceholderFor(ref)}
                // A WORDED PROMPT ("after set 1", "enter") in the small plain face: in the big number face it was cut
                // off ("after s") at 390px (15 Nov 2026).
                value={isBW ? '' : input.weight}
                onChange={e => updateInput(ref, 'weight', e.target.value)}
                onFocus={e => { e.currentTarget.select(); scrollRowIntoView(e) }}
                className={`border-0 shadow-none ${onCard ? 'set-box' : 'h-11 rounded-[8px] bg-[color:var(--surface-raised)]'} ${!isBW && !/^[\d.]+$/.test(weightPlaceholderFor(ref)) ? 'placeholder:font-sans placeholder:text-xs placeholder:font-normal' : ''} ${onCard ? `pl-2 text-center font-mono text-[1.25rem] font-bold ${isBodyweightCapable ? 'pr-[calc(38px+0.95rem)] @max-[7.1em]:pr-[42px]' : 'pr-[1.7rem] @max-[5.8em]:pr-2'}` : `text-sm ${plateButton ? 'pr-10' : ''}`} ${isSaved || onCard ? 'text-foreground' : 'text-[color:var(--role-ai-text)]'} ${isBW ? 'text-muted-foreground' : ''} ${rowErrors[k] ? 'ring-1 ring-destructive' : rowWarnings[k] ? 'ring-1 ring-amber-500' : ''}`}
                disabled={isBW}
              />
              {/* THE UNIT IN THE BOX (X1b): a number never reaches a screen without its unit. */}
              {onCard && !isBW && (
                <span aria-hidden className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-[0.6875rem] text-muted-foreground ${isBodyweightCapable ? 'right-[38px] @max-[7.1em]:hidden' : 'right-2.5 @max-[5.8em]:hidden'}`} data-unit="kg">kg</span>
              )}
              {onCard && isBodyweightCapable && (
                <Button
                  variant={isBW ? 'default' : 'outline'}
                  size="sm"
                  className="absolute right-[5px] top-1/2 h-8 w-[32px] -translate-y-1/2 px-0 text-[0.625rem] font-bold"
                  onClick={() => toggleBodyweight(ref)}
                  aria-label="Toggle bodyweight"
                  aria-pressed={isBW}
                >
                  BW
                </Button>
              )}
              {plateButton && onOpenPlateCalc && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute right-[3px] top-1 h-9 w-[32px] rounded-[8px] p-0 disabled:opacity-40"
                  style={{ background: 'color-mix(in srgb, var(--role-ai) 12%, transparent)', color: 'var(--ramp-label)' }}
                  onClick={() => onOpenPlateCalc(parseFloat(input.weight || defaultWeightFor(ref)) || 0, plateBarKg(catalogEntry))}
                  disabled={isBW}
                  aria-label="Plate calculator"
                  data-testid="row-plate-calc"
                >
                  <Disc className="size-[15px]" aria-hidden />
                </Button>
              )}
            </div>
            )}
            {/* The implement's mark, or the bodyweight switch where the
                movement can be done without load. */}
            {onCard ? null : bandOnly ? <span aria-hidden /> : isBodyweightCapable ? (
              <Button
                variant={isBW ? 'default' : 'outline'}
                size="sm"
                className="h-7 w-7 text-[0.625rem] font-bold px-0"
                onClick={() => toggleBodyweight(ref)}
                aria-label="Toggle bodyweight"
                  aria-pressed={isBW}
              >
                BW
              </Button>
            ) : (
              <span aria-hidden className="flex justify-center text-muted-foreground"><Dumbbell className="size-3.5" /></span>
            )}
            <div className="relative min-w-0">
            <Input
              id={`setgrid-reps-${exerciseId}-${k}`}
              data-set-box=""
              type="number"
              min="0"
              max={maxCountFor(prescriptionType)}
              step="1"
              /* Never '0' as a fallback: that suggested the exact value the
                 save refuses, on the one session where the fallback applies. */
              aria-label={`${exerciseName} ${setLabelLong(ref).toLowerCase()} ${logColumnLabel.toLowerCase()}`}
              placeholder={blankRepsFor(ref)}
              value={input.reps}
              onChange={e => updateInput(ref, 'reps', e.target.value)}
              onFocus={e => { e.currentTarget.select(); scrollRowIntoView(e) }}
              className={`border-0 shadow-none ${onCard ? `set-box text-center font-mono text-[1.25rem] font-bold ${logColumnLabel === 'Reps' ? 'pl-1.5 pr-[2.1rem] @max-[16.5rem]/sets:px-1' : 'px-1'}` : 'h-11 rounded-[8px] bg-[color:var(--surface-raised)] text-sm'} ${isSaved || onCard ? 'text-foreground' : 'text-[color:var(--role-ai-text)]'} ${rowErrors[k] ? 'ring-1 ring-destructive' : ''}`}
            />
            {onCard && logColumnLabel === 'Reps' && (
              <span aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[0.6875rem] text-muted-foreground @max-[16.5rem]/sets:hidden" data-unit="reps">reps</span>
            )}
            </div>
            <div className="flex items-center justify-end gap-1">
              {!onCard && isPRSet && (
                <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[0.625rem] font-medium bg-primary/15 text-primary-text glow-mint whitespace-nowrap ${animatingPr ? 'animate-pulse scale-110' : ''} transition-transform`}>
                  <Trophy className="size-2.5" />
                  PR
                </span>
              )}
              {/* 2a: a logged set's tick is filled (mint, violet on a ramp row);
                  one still to do is an outline, and the set to do NEXT glows.
                  data-tour ONLY while the row is still open: the tour waits for
                  it to DISAPPEAR, which happens precisely when the save lands
                  (see AppTour's measure loop). */}
              <Button
                data-tour={isSaved || offersNoWeight(ref) ? undefined : 'setrow'}
                variant="ghost"
                size="icon"
                className={`hit-slop-44 shrink-0 ${onCard ? 'set-tick size-[50px] @max-[16.5rem]/sets:size-[44px] rounded-[17px]' : 'size-[30px] rounded-[10px]'} ${isActive ? 'glow-pulse' : ''}`}
                // ON THE CARD THE ONE TO PRESS IS THE FILLED ONE, and a logged set's is a quiet tint (index.css, set-tick).
                style={onCard ? undefined : isSaved ? {
                  background: warm ? 'var(--ramp-button)' : 'linear-gradient(180deg, color-mix(in oklab, var(--primary) 84%, white), var(--primary-2))',
                  color: warm ? 'var(--ramp-on)' : 'var(--primary-foreground)',
                } : {
                  // THE EDGE IS A BORDER, NOT A SHADOW (22 Dec 2026): the next set's glow animates its shadow, which took the
                  // edge with it, so on a light theme the one tick to press was the only one with no box round it.
                  border: `1.5px solid ${warm ? (isActive ? 'var(--ramp-label)' : 'var(--ramp-rail)') : isActive ? 'var(--primary)' : 'color-mix(in srgb, var(--primary) 55%, transparent)'}`,
                  boxShadow: isActive ? `0 0 14px ${warm ? 'color-mix(in srgb, var(--role-ai) 60%, transparent)' : 'rgba(var(--glow-rgb), .6)'}` : undefined,
                  color: warm ? 'var(--ramp-label)' : 'var(--primary-text)',
                }}
                onClick={() => handleSaveSet(ref)}
                // WHAT THIS TICK WOULD SAVE, said on the tick itself, for the
                // Exercise tab's "Log set 3 · Bench 80 kg × 6" button. The same
                // expressions the two boxes show, so the button can only ever
                // describe what this tick saves — and it presses this tick.
                data-next-set={!isSaved && !drop ? setLabelLong(ref) : undefined}
                // Every tick, saved or open, so the running button can find the last set he logged (next-set-label.ts).
                data-set-tick={isSaved ? 'saved' : 'open'}
                // EMPTY when there is no weight to take: the button then
                // opens the box instead of pressing a tick that would refuse.
                data-next-weight={!isSaved && !drop ? (isBW ? 'BW' : probeNeedsWeight(ref) ? '' : (input.weight || defaultWeightFor(ref))) : undefined}
                data-next-unit={!isSaved && !drop ? (loadUnitLabel ?? 'kg') : undefined}
                // ADDED WEIGHT IS SAID AS ADDED (the lead's review, 4 Dec 2026): "Pull-Ups +15 kg × 8", never a 15 kg lift.
                data-next-added={!isSaved && !drop && takesAddedLoad ? '1' : undefined}
                data-next-weight-box={!isSaved && !drop ? `setgrid-weight-${exerciseId}-${rowKey(ref)}` : undefined}
                data-next-reps-box={!isSaved && !drop ? `setgrid-reps-${exerciseId}-${rowKey(ref)}` : undefined}
                data-next-reps={!isSaved && !drop ? (input.reps || blankRepsFor(ref)) : undefined}
                data-next-counts={!isSaved && !drop && prescriptionUnit(prescriptionType) !== 'reps' ? prescriptionUnit(prescriptionType) : undefined}
                // THE KIND IS IN THE SPOKEN LABEL TOO: warm-up 2 and working set
                // 2 are two different ticks.
                aria-label={!isSaved
                  ? `Save ${setLabelLong(ref).toLowerCase()}`
                  : didNotSave
                    ? `${setLabelLong(ref)} didn't save — save it again`
                    : edited
                      ? `${setLabelLong(ref)} changed, save it again`
                    : sync === 'waiting'
                      ? `${setLabelLong(ref)} waiting to send`
                      : `${setLabelLong(ref)} saved`}
              >
                <Check className={onCard ? 'size-5' : 'size-3.5'} strokeWidth={onCard ? 3 : undefined} />
              </Button>
            </div>
          </div>
          {/* THE RECEIPT NAMES THE ROW IT IS FOR. It read the WORKING logs by
              set number and printed "Set 3", so two things were wrong at once:
              a drop showed its PARENT's numbers under it, and a saved ramp row
              showed the working set of the same number — R2's receipt reading
              out working set 2. A logged ramp row now gets its own receipt and
              its own delete, which it had neither of before. Both halves are
              the standing rule ("two rows must not share one spoken name")
              meeting the rows this screen has gained since it was written. */}
          {isSaved && (() => {
            const logged = loggedRowFor(ref)
            if (!logged) return null
            const armed = confirmDeleteSet === k
            // THE RECEIPT SAYS WHAT IS TRUE OF THIS ROW. "✓" means the phone
            // has it and nothing has gone wrong — which is what the tick has
            // always meant here (the store is local-first; see its header).
            // A set that has been waiting on a connection says so, and a set
            // the server refused says so and offers the one thing to do
            // about it. Neither ever just disappears.
            // IN ITS OWN UNIT (M42): "33 reps" was a 33-second plank, and
            // "1 reps" was one rep.
            const reading = setReading({
              count: logged.reps_completed,
              unit: logged.unit ?? prescriptionUnit(prescriptionType),
              isBodyweight: !!logged.is_bodyweight,
              weightKg: logged.weight_kg,
              addedLoadKg: logged.added_load_kg ?? null,
              unloadedWord: catalogEntry ? unloadedLoadLabel(catalogEntry) : null,
            })
            const state = logged.syncStatus
            // THE FIRST TIME A LIFT IS LOGGED, where a PR badge used to be.
            // It was a trophy; a first log has nothing before it to beat
            // (pr-engine's comparePR). Said once per exercise, under its
            // first working set, and only when the app has read the history
            // it is making a claim about.
            const firstLog = !drop && !isWarm(ref) && !!profileId
              && ref.setNumber === Math.min(...existingLogs.map(l => l.set_number))
              && isFirstTimeLogged(profileId, exerciseName, today)
            return (
              <>
              <div className={`flex items-center justify-between gap-2 -mt-0.5 ${drop ? 'pl-5 pr-1' : 'px-1'}`} data-testid="set-receipt">
                <p className={`min-w-0 text-[0.625rem] ${state === 'failed' ? 'text-destructive' : state === 'waiting' ? 'text-[color:var(--role-warn-text)]' : 'text-primary-text'}`}>
                  {setLabelLong(ref)}: {reading}{state === 'failed' ? ` · ${SET_DID_NOT_SAVE}` : state === 'waiting' ? ` · ${SET_WAITING_TO_SEND}` : ' ✓'}
                </p>
                {/* THE BEST SITS ON ITS OWN SET'S LINE (22 Dec 2026): over the tick, half of it was mint on mint. */}
                {onCard && isPRSet && (
                  <span data-testid="set-pr" className={`mr-auto inline-flex shrink-0 items-center gap-0.5 rounded-full border border-primary/50 px-1.5 py-0.5 text-[0.625rem] font-bold text-primary-text ${animatingPr ? 'animate-pulse' : ''}`}>
                    <Trophy className="size-2.5" aria-hidden />
                    PR
                  </span>
                )}
                {state === 'failed' && profileId && (
                  <button
                    type="button"
                    data-testid="set-retry"
                    onClick={() => retrySet({ userId: profileId, date: today, exerciseId, setNumber: ref.setNumber, isWarmup: isWarm(ref), dropIndex: ref.dropIndex ?? 0 })}
                    className="hit-slop-44 flex shrink-0 items-center gap-1 text-[0.625rem] font-medium text-foreground"
                    aria-label={`Try saving ${setLabelLong(ref).toLowerCase()} again`}
                  >
                    <RotateCcw className="size-2.5" />
                    Retry
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDeleteSet(ref)}
                  className={`hit-slop-44 flex shrink-0 items-center gap-1 text-[0.625rem] ${armed ? 'font-medium text-destructive' : 'text-muted-foreground'}`}
                  aria-label={armed ? `Confirm delete ${setLabelLong(ref).toLowerCase()}` : `Delete ${setLabelLong(ref).toLowerCase()}`}
                >
                  <Trash2 className="size-2.5" />
                  {armed ? 'Tap to confirm' : 'Delete'}
                </button>
              </div>
              {firstLog && (
                <p className="px-1 text-[0.625rem] text-muted-foreground" data-testid="first-log-note">{FIRST_LOG_NOTE}</p>
              )}
              </>
            )
          })()}
          {/* "+ ADD A DROP" — one link, under the last row of the last logged
              set. The handoff labelled it "−25%"; it says the KILOS it will
              put in the box instead, which is the same deviation the
              calibration chips two blocks down already make and for the
              measured reason recorded there: a percentage that snaps to a
              plate step names a weight the app will not actually offer. At a
              27.5kg base, "−25%" lands on 20kg, which is −27%. The number on
              the control is the number in the box. */}
          {showAddDrop && (() => {
            const above = loggedRowFor(ref)
            const target = above && !above.is_bodyweight && Number(above.weight_kg) > 0
              ? dropWeightFrom(Number(above.weight_kg))
              : null
            return (
              <button
                type="button"
                data-testid="add-drop"
                onClick={() => handleAddDrop(setNumber)}
                className="hit-slop-44 flex items-center gap-1 text-[0.6875rem] text-primary-text pl-[34px] -mt-0.5"
                aria-label={target != null
                  ? `Add a drop after set ${setNumber}, starting at ${target}kg`
                  : `Add a drop after set ${setNumber}`}
              >
                <Plus className="size-3" />
                {target != null ? `Add a drop · ${target}kg` : 'Add a drop'}
              </button>
            )
          })()}
          {rowErrors[k] && (
            <p className="text-[0.625rem] text-destructive px-1 -mt-0.5">{rowErrors[k]}</p>
          )}
          {/* Amber, not red: nothing has been refused here and nothing has
              gone wrong — the app has noticed something and is asking. Same
              tone the plate calculator uses for "you may not own these
              plates." */}
          {rowWarnings[k] && (
            <p className="text-[0.625rem] text-amber-600 dark:text-amber-400 px-1 -mt-0.5" data-testid="weight-warning">
              {rowWarnings[k]}
            </p>
          )}
          {/* WHOSE NUMBERS ARE THOSE. Ashley read her own last session — 9,
              11, 11 — as a prescription, because the faint figures in the
              boxes are her history wherever she has any and the app's
              suggestion wherever she has none, drawn identically. Her ruling,
              18 Sep 2026, from three options: mark them, leave them in the
              boxes. Only where a ghost is actually driving the placeholder,
              and never once the row is saved — then the boxes hold today's
              real numbers and the marker would be describing nothing. */}
          {/* THE HOLD TIMER (M42): a line under a timed set's row, so the
              row itself keeps its columns and its tap targets. */}
          {prescriptionType === 'time' && !warm && !drop && !isSaved && (
            holdOneSide && rowKey(holdOneSide.ref) === k ? (
              <span className="flex items-center gap-3 px-1 -mt-0.5 text-[0.75rem] font-semibold">
                <button type="button" data-testid="hold-one-side" className="hit-slop-44 text-primary-text" onClick={() => { const o = holdOneSide; setHoldOneSide(null); finishHold(o.ref, o.seconds) }}>
                  Log {holdOneSide.seconds} s (one side)
                </button>
                <button type="button" data-testid="hold-discard" className="hit-slop-44 text-muted-foreground" onClick={() => setHoldOneSide(null)}>Discard</button>
              </span>
            ) : holdTimer && holdNow && rowKey(holdTimer.ref) === k ? (
              <button
                type="button"
                data-testid="hold-timer-stop"
                data-hold-phase={holdNow.phase}
                className="hit-slop-44 px-1 -mt-0.5 text-left text-[0.75rem] font-semibold text-primary-text tabular-mono"
                onClick={() => {
                  // The shorter side's seconds; one side only, asked; nothing held yet, nothing logged (the watch's rule).
                  const r = holdStop(holdTimer.ms, holdTimer.target, holdPerSide)
                  if (r.log > 0) finishHold(ref, r.log)
                  else { finishHold(ref, 0); if (r.oneSide > 0) setHoldOneSide({ ref, seconds: r.oneSide }) }
                }}
              >
                {holdLine(holdNow, holdPerSide)} · Stop
              </button>
            ) : (
              <button
                type="button"
                data-testid="hold-timer-start"
                className="hit-slop-44 px-1 -mt-0.5 text-left text-[0.75rem] font-semibold text-primary-text disabled:opacity-40"
                disabled={!!holdTimer}
                onClick={() => { holdPhaseSeen.current = null; setHoldOneSide(null); setHoldTimer({ ref, startedAt: Date.now(), target: holdSecondsFor(ref, input.reps), ms: 0 }) }}
              >
                Start {holdSecondsFor(ref, input.reps)}s{holdPerSide ? ' each side' : ''}
              </button>
            )
          )}
          {/* AND WHEN THE WEIGHT IS THE SET JUST DONE (H25): said only where it
              differs from today's plan, the one case a reader could mistake
              the faint number for a prescription. */}
          {/* THE HARDER OPTION ON A BODYWEIGHT LIFT (4 Dec 2026): the set above beat the top by 3+ reps. A line, never a
              number in the box; the same gate as the effort question, never on a first session back or a held day. */}
          {!isSaved && !warm && !drop && bodyweightLift && (() => {
            const line = bodyweightSetNudge({
              setNumber: ref.setNumber,
              logged: existingLogs,
              repHigh: repRange(prescribedReps)?.[1] ?? null,
              enabled: askEffort && !ignoreLastTime && !noHeavierToday,
              allowance: bodyweightLift.allowance,
              currentAddedKg: bodyweightLift.addedKg ?? null,
            })
            return line ? <p className="text-[0.625rem] text-primary-text px-1 -mt-0.5 text-right" data-testid="bodyweight-set-nudge">{line}</p> : null
          })()}
          {!isSaved && !warm && !drop && !isBW && (() => {
            const blank = workingBlankFor(ref)
            const plan = perSetLoadKg?.[ref.setNumber - 1] ?? suggestedLoadKg ?? null
            const nudge = blank.source === 'carried' ? nudgeFor(ref) : null
            if (nudge) {
              return (
                <p className="text-[0.625rem] text-primary-text px-1 -mt-0.5 text-right" data-testid="set-nudge" data-direction={nudge.direction}>
                  {setNudgeLine(nudge)}
                </p>
              )
            }
            // Not for a bodyweight carry: "0 · weight from set 1" says nothing.
            if (blank.source !== 'carried' || blank.fromSet == null || String(plan) === blank.text || !(Number(blank.text) > 0)) return null
            return (
              <p className="text-[0.625rem] text-muted-foreground/80 px-1 -mt-0.5 text-right" data-testid="carried-weight">
                {sameAsSet(blank.fromSet)}
              </p>
            )
          })()}
          {ghost && !isSaved && (
            <p className="text-[0.625rem] text-muted-foreground/80 px-1 -mt-0.5 text-right" data-testid="last-time">
              {lastTime(loggedSetReading(ghost))}
            </p>
          )}
          {restHere && <InlineRest warmupOf={warm && rowIndex !== lastWarmupRowIndex ? exerciseName : undefined} />}
          {/* "+ Add warm-up" sits with the build-up it adds to, inside the open ramp. */}
          {hasFold && showWarmupControls && warm && rowIndex === lastWarmupRowIndex && addWarmupButton}
          </React.Fragment>
        )
      })}
      {/* ONE "Add set", NOT TWO. The build-up has its own control because it
          is a different question — a fourth ramp step is not a fourth working
          set. On today's card it sits inside the open ramp (2a); with nothing
          to fold it stays here. VIOLET, because it adds a RAMP row. */}
      {!hasFold && showWarmupControls && addWarmupButton}
      {((askEffort && lastWorkingLog) || tourEffortPreview) && (
        <div className="mt-2 space-y-1.5" data-testid="lift-effort" data-tour={tourEffortPreview ? 'effort' : undefined}>
          <p className="text-[0.75rem] text-muted-foreground">{EFFORT_ASK}</p>
          <div role="group" aria-label={EFFORT_ASK} className="flex gap-2">
            {(['easy', 'right', 'hard'] as const).map(effort => (
              <button
                key={effort}
                type="button"
                data-effort={effort}
                aria-pressed={felt === effort}
                onClick={() => sayEffort(effort)}
                className={`min-h-[44px] flex-1 rounded-full border px-2 text-[0.8125rem] font-medium ${felt === effort ? 'border-primary text-primary-text' : 'border-border text-muted-foreground'}`}
              >
                {effortLabel(effort)}
              </button>
            ))}
          </div>
          {felt && <p className="text-[0.75rem] text-muted-foreground" data-testid="lift-effort-line">{bodyweightLift ? bodyweightEffortLine(felt, { belted: bodyweightLift.belted, offerOpen: bodyweightOfferOpen(bodyweightLift.allowance, bodyweightLift.addedKg) }) : effortLine(felt, easyMove)}</p>}
        </div>
      )}
      <div className={onCard ? 'flex flex-wrap items-center justify-between gap-x-3 pt-1.5' : ''}>
        <button
          type="button"
          className={`hit-slop-44 flex items-center gap-1.5 px-0.5 ${onCard ? 'min-h-11 text-[0.9375rem] font-semibold' : 'mt-1 min-h-9 text-[0.75rem] text-muted-foreground'}`}
          onClick={handleAddExtraSet}
          data-testid="add-set"
        >
          <Plus className={onCard ? 'size-4' : 'size-3'} aria-hidden />
          Add set
        </button>
        {/* Not for a belt: one plate on a chain is not a bar, and +15 kg read as "lighter than the 20 kg bar". */}
        {onCard && plateLift && !catalogEntry?.accepts_added_load && (
          <button
            type="button"
            className="body-key flex min-h-11 items-center gap-2 rounded-full px-4 text-[0.9375rem] font-semibold"
            onClick={() => {
              const ref = activeRow ?? rowRefs.filter(r => r.kind === 'working').pop()
              // A set still waiting on "How was set 1?" has no weight of its own yet: the last one lifted, never an empty calculator.
              const kg = (ref && Number(inputFor(ref).weight || defaultWeightFor(ref))) || Number(existingLogs[existingLogs.length - 1]?.weight_kg)
              onOpenPlateCalc?.(kg || 0, plateBarKg(catalogEntry))
            }}
            data-testid="card-plate-calc"
          >
            <Dumbbell className="size-[18px] text-primary-text" aria-hidden />
            Plate calculator
          </button>
        )}
      </div>
    </div>
  )
}

/**
 * WHAT THE SECOND COLUMN IS COUNTING — AND IN WHAT.
 *
 * Ashley, 18 Sep 2026, on her suitcase carry: *"says distance 40 but it's not
 * clear if that's feet meters etc."* The header said "Distance", the box said
 * 40, and the unit was sitting in the prescription the whole time ("3x40m")
 * and was thrown away on the way to the screen.
 *
 * This is the standing rule one column across: a number never reaches a screen
 * without its unit. `Reps` is the one label that needs none, because the unit
 * IS the word.
 */
export function getRepsColumnLabel(reps: string, prescriptionType?: string): string {
  const kind = ((): string => {
    switch (prescriptionType) {
      case 'time': return 'Hold'
      case 'distance_load': return 'Distance'
      case 'intervals': return 'Work'
      case 'steady_state': return 'Duration'
      case 'reps': return 'Reps'
    }
    if (reps.includes('min')) return 'Duration'
    if (reps.endsWith('s')) return 'Time'
    if (reps.endsWith('m')) return 'Distance'
    return 'Reps'
  })()
  if (kind === 'Reps') return kind
  const unit = unitOfPrescription(reps)
  return unit ? `${kind} \u00b7 ${unit}` : kind
}

/**
 * The unit the prescription itself is written in, read off the string rather
 * than guessed from the kind — "40m" is metres, "45s" seconds, "3min" minutes.
 * Returns null when the prescription carries no unit, so the caller shows the
 * bare kind rather than a made-up one.
 */
function unitOfPrescription(reps: string): string | null {
  const m = /([0-9])\s*(min|m|s|km|mi|ft|yd)\b/i.exec(reps.trim())
  return m ? m[2].toLowerCase() : null
}
