import { setDumbbellRack } from './dumbbell-rack'
import { blockSwapWeeks } from './block-swap-until'
import { forWeek } from './edit-week'
import type { MesocycleWeek, Exercise, UserProfile, WorkoutDay } from './types'
import { cardioInsideHealth } from './hard-days'
import type { DayGuard } from './plan-guard'
import { getSmartReplacements, NEAREST_PATTERN_FALLBACK, type ExerciseEntry, getExerciseEntry, dayLiftPatterns } from './exercise-db'
import { insideEstimate, estimateHolds, getConstrainedPool, heldBackForPattern, heldBackNow, getFlaggedJoints, daysOwnPatterns, mapMovementPattern, mapTier, deriveFatigueCost, fixedUnitPrescription, isTempoEligible, repRangeForIncomingExercise, knownWorkingWeightsFor, EQUIPMENT_QUALITY_TIERS, hasBetterLoadingPeer, POOL_WIDE_IMPLEMENT_TIERS, withCompoundPlaced } from './exercise-plan'
import { prescribeLoad, type LoadPrescription, isExternallyLoaded, DELOAD_LOAD_FRACTION, impliedMaxKg, weightForMaxKg, printedClimbCapKg, capToPlateKg, loadingMode, roundToPlate, isLoadedCompoundEntry } from './load-prescription'
import { getGoalPolicy } from './goal-policies'
import { resolveLoadFields, primerPrescription } from './warmup'
import { lifterContextOf } from './lifter-context'
import { healthRepFloor } from './health-training'
import { healthSetCeiling, HEALTH_SET_RPE_CEILING } from './health-conditions'
import { BLUEPRINTS_IN_BUILD } from './plan-source'
import { pricedFor, sheetChoices, sheetPick, sheetRow } from './blueprint-edit'
import { PHASE_CONFIGS, getPhaseTempo, formatTempo, stepHoldSeconds, phaseOfLabel } from './periodization'
// Dynamically imported inside recomputeLoad(), not statically here — importing
// progression-engine.ts pulls in supabase.ts, which reads import.meta.env at
// module-evaluation time. That's fine in the real (Vite) app, but it means
// any plain-Node/tsx script touching this module (audits, verification
// scripts with no Supabase env) would crash on import alone, even when the
// history lookup is never actually reached (e.g. no profile.id).

// ---------------------------------------------------------------------------
// Rebuilt swap/ban (Part 7)
// ---------------------------------------------------------------------------
// The old implementation mutated `exercisePlan` while the UI renders from
// `mesocycle` — swap/ban had no visible effect at all in the normal case.
// Candidates came from the raw EXERCISE_DATABASE (no equipment/injury/skill
// filtering), and the substitute inherited the outgoing exercise's load
// wholesale instead of getting a fresh prescription. This module is the
// single source of truth for both operations, targeting `mesocycle`
// directly; App.tsx persists the returned array via
// saveMesocycleWeek/saveMesocycle (src/lib/mesocycle-persistence.ts).

export type SwapScope = 'today' | 'permanent'

/**
 * A ranked swap option. `offStyle` is true when the exercise survives every
 * constraint EXCEPT the trainee's training style — shown, below the ones that
 * match, per Ashley's 18 Sep 2026 ruling. It is a fact about the option, not a
 * sentence: the words belong to the screen and live in the phrasebook.
 */
export type ReplacementCandidate = { exercise: ExerciseEntry; note: string; offStyle: boolean }

/** Constraint-filtered, ranked candidates for swapping OUT `exerciseName` — the same pool equipment/injury/style/skill filtering that generation itself uses. */
/**
 * @param soft  Soft exercise likes/dislikes — a LEAN, not a ban. Liked
 *   movements float toward the top of the swap list, disliked ones sink; the
 *   set of candidates is identical either way. This is the only place they
 *   are allowed to act: VISION-ARCHITECTURE.md §1.2 scopes soft exercise
 *   preferences to `getReplacementCandidates` and explicitly leaves rotation
 *   unaffected, and the doc records why (threading a ranker into
 *   `rotateVariation` means changing two exported signatures, generateMesocycle's
 *   parameter list, and the audit's independent copies).
 *
 *   compileSoftExercisePreferences existed for this and had ZERO call sites —
 *   its own comment said "scoped to swap-candidate ranking only
 *   (mesocycle-edit.getReplacementCandidates)", describing a wiring that was
 *   never done. Optional so the callers with no memory to hand (the audit,
 *   plan-adaptations' internal sweeps) keep their existing behaviour exactly.
 */
export function getReplacementCandidates(
  exerciseName: string,
  profile: UserProfile,
  exclusions: string[],
  soft?: { liked: string[]; disliked: string[] },
  /** The day's lifts' patterns (dayLiftPatterns), when the caller knows the day: a warm-up is swapped for one that suits it. */
  dayPatterns?: string[],
  /** The day the exercise is on, when the caller has it: on a day from the session sheet its place's own list comes first. */
  onDay?: Pick<WorkoutDay, 'day_type' | 'sheet_block' | 'exercises'>,
): ReplacementCandidate[] {
  // TWO POOLS, AND THE STRICT ONE IS WHAT "MATCHES YOUR STYLE" MEANS.
  //
  // Ashley, 18 Sep 2026, standing next to a leg-curl machine on a functional
  // plan: the shortlist was two sliders and a band, because all three machine
  // leg curls are tagged bodybuilding and nothing functional. Measured that
  // day — 31 of the catalogue's 45 machine and cable entries carry no
  // functional tag — so this was never one movement being mislabelled.
  //
  // Her ruling, from three options: SHOW THEM, LOWER DOWN. Options matching
  // her style stay at the top, the rest sit below with a line saying so, and
  // nothing about anyone's PLAN changes. She rejected retagging the machines
  // (which would start prescribing them to every functional trainee) and
  // leaving it (which left the search box as the only route to a machine).
  //
  // MEMBERSHIP OF THE STRICT POOL IS THE TEST, rather than reading
  // `style_tags` here. `stageStyleFilter` is not a tag lookup — it exempts
  // rehab movements for a flagged joint and holds a per-pattern floor — so a
  // local re-implementation would disagree with it exactly the way
  // `getExerciseCompatibilityWarnings`'s hand-rolled equipment test once did.
  const pool = getConstrainedPool(profile, exclusions)
  let wide = getConstrainedPool(profile, exclusions, { skipStyle: true })
  // THE LAST OF A PATTERN (25 Dec 2026): with no version he can do of the same movement left, the ones the day-one rule holds
  // back are offered rather than a different movement (a 130 kg beginner's only other row had become a glute bridge).
  const leaving = getExerciseEntry(exerciseName)
  const another = (from: readonly ExerciseEntry[]) => leaving ? from.filter(e => e.movement_pattern === leaving.movement_pattern && e.name !== leaving.name && e.mechanics_tier !== 'primer') : []
  // ...but first the version a ban would find: the easier push-ups and the chest squeeze come into his pool only once nothing
  // before them is left, so they are read with the outgoing move already gone.
  if (leaving && leaving.mechanics_tier !== 'primer' && another(wide).length === 0) wide = [...wide, ...another(getConstrainedPool(profile, [...exclusions, leaving.name], { skipStyle: true }))]
  if (leaving && leaving.mechanics_tier !== 'primer' && another(wide).length === 0) {
    wide = [...wide, ...heldBackForPattern(profile, exclusions, leaving.movement_pattern).filter(e => !wide.some(w => w.name === e.name))]
  }
  const onStyle = new Set(pool.map(e => e.name))
  // The flagged joints ride along for the NOTE only — getConstrainedPool has
  // already done every bit of filtering. Without them a cross-training
  // suggestion ("a squat, instead of your bench press") arrives unexplained.
  const restingJoints = [...getFlaggedJoints(profile.injuries ?? [])]
  const ranked = getSmartReplacements(exerciseName, wide, profile.training_experience || 'novice', exclusions, restingJoints, dayPatterns)

  // IMPROVISED KIT SINKS, IT DOES NOT VANISH. getSmartReplacements ranks on
  // tier, joint stress and muscle overlap and has no equipment term at all, so
  // on 8 Sep 2026 all five lateral raises tied exactly and the order fell out
  // of catalogue position.
  //
  // ONE DEFINITION, SHARED WITH THE ENGINE AND THE SCORER — 21 Sep 2026. This
  // used to restate the question inline, on `movement_pattern` and with no
  // test of whether the "better" peer could actually be loaded — the exact
  // shape that let a full-gym ban of Lat Pulldown offer Pull-Ups (Assisted)
  // above Band Lat Pulldown (an assistance machine REDUCES load, it does not
  // add it) and let a band lat pulldown lose to Pull-Up Negatives (which
  // cannot be loaded at all). Every edit path that reaches here — screen and
  // coach swap, the replacement offered after a ban, session rebuild, and
  // injury/profile adaptation — now asks the identical question generation
  // and the quality scorer ask.
  //
  // SCOPE MATCHES GENERATION: pool-wide for the tiers in
  // POOL_WIDE_IMPLEMENT_TIERS ("do they own a better tool", a question about
  // their gym), scoped to this shortlist everywhere else — a trainee whose
  // kit really is a backpack never has the only thing they own demoted for
  // want of a peer that isn't even a real option.
  const equipment = equipmentTierFor(profile)
  const demoted = new Set<string>()
  if (equipment && EQUIPMENT_QUALITY_TIERS.has(equipment)) {
    const peerPool = POOL_WIDE_IMPLEMENT_TIERS.has(equipment) ? pool : ranked.map(c => c.exercise)
    for (const c of ranked) {
      if (hasBetterLoadingPeer(c.exercise, peerPool)) demoted.add(c.exercise.name)
    }
  }
  const equipmentSorted = demoted.size === 0
    ? ranked
    : ranked
        .map((c, i) => ({ c, i, d: demoted.has(c.exercise.name) ? 1 : 0 }))
        .sort((a, b) => a.d - b.d || a.i - b.i)
        .map(x => x.c)

  // A LOADED LIFT IS NOT REPLACED BY AN UNLOADED ONE, BY DEFAULT.
  //
  // Ashley, 10 Sep 2026, standing in a full gym: swapping her leg curl offered
  // two bodyweight sliders and a resistance band ABOVE the two leg-curl
  // machines, which sat fourth and fifth. She had to scroll past three options
  // that carry no weight at all to reach one that does — and the swap she took
  // came back with no prescribed weight, because there was none to prescribe.
  // getSmartReplacements ranks on tier, joint stress and muscle overlap and has
  // no notion of whether a thing can be loaded.
  //
  // Only applies when the OUTGOING exercise is itself externally loaded:
  // replacing a plank with a slider is not a downgrade. A stable partition
  // like the two around it, never a filter — a busy machine is exactly when
  // someone wants the slider, just not offered ahead of the machine.
  const outgoing = getExerciseEntry(exerciseName)
  const outgoingIsLoaded = outgoing ? isExternallyLoaded(outgoing) : false

  // Stable partition, never a filter: a disliked movement stays offered — it
  // is a lean, and someone who asks for a swap may still want it. Order is
  // preserved within each band so the ranker underneath still decides.
  const bySoftPreference = <T extends { exercise: ExerciseEntry }>(list: T[]): T[] => {
    if (!soft || (soft.liked.length === 0 && soft.disliked.length === 0)) return list
    const liked = new Set(soft.liked)
    const disliked = new Set(soft.disliked)
    const rank = (name: string) => (liked.has(name) ? 0 : disliked.has(name) ? 2 : 1)
    return list
      .map((c, i) => ({ c, i, r: rank(c.exercise.name) }))
      .sort((a, b) => a.r - b.r || a.i - b.i)
      .map(x => x.c)
  }

  // Style sinks an option; it never removes one. Within each band the order
  // everything above produced is preserved exactly.
  const byStyle = (list: { exercise: ExerciseEntry; note: string }[]): ReplacementCandidate[] =>
    list
      .map((c, i) => ({ c, i, s: onStyle.has(c.exercise.name) ? 0 : 1 }))
      .sort((a, b) => a.s - b.s || a.i - b.i)
      .map(x => ({ ...x.c, offStyle: x.s === 1 }))

  // WEIGHT IS THE OUTERMOST KEY, AND THAT IS ASHLEY'S RULING OF 18 Sep 2026,
  // from three options, made to settle a collision between two of her own.
  //
  // Widening the list for style (above) handed her 10 Sep rule the very
  // problem it was written for: a slider that matched her style landed above
  // a machine that did not, so a loaded lift was again offered bodyweight
  // replacements first. Measured — 8 movements in the hybrid catalogue alone,
  // among them the lateral raise and the shrug.
  //
  // Her ruling: WEIGHT ALWAYS WINS. For a lift that carries a number, every
  // loaded alternative comes first whatever its style, each marked; the
  // unloaded ones follow. She rejected keeping style outermost (it re-creates
  // the 10 Sep report with a sentence of explanation attached) and a narrow
  // override that fired only where her style offered nothing loaded (two
  // different orderings depending on the catalogue is not a rule anyone can
  // hold in their head).
  //
  // So the sort keys, outermost first: a STATED like, then loaded, then style,
  // then implement quality, then the ranker.
  //
  // A STATED LIKE STAYS ON TOP OF ALL OF IT, and that is a deliberate limit on
  // her ruling rather than an oversight. She was asked about style against
  // weight and ruled on exactly that; the 10 Sep rule this restores order to
  // says a loaded lift is not replaced by an unloaded one BY DEFAULT, and
  // "I like push-ups" is not the default — it is an instruction. Found by
  // `test:soft-preferences` going red when this ordering was first built with
  // weight above everything: liking the one off-style bodyweight option no
  // longer brought it to the front, which is behaviour nobody asked to change.
  //
  // The loaded key is the only conditional one — replacing a plank with a
  // slider is not a downgrade, so an unloaded outgoing lift has no loaded band
  // at all and style leads inside each preference band.
  const styled = byStyle(equipmentSorted)
  const weighted = !outgoingIsLoaded ? styled : styled
    .map((c, i) => ({ c, i, u: isExternallyLoaded(c.exercise) ? 0 : 1 }))
    .sort((a, b) => a.u - b.u || a.i - b.i)
    .map(x => x.c)
  if (!BLUEPRINTS_IN_BUILD) return bySoftPreference(weighted)
  const row = onDay?.exercises.find(e => e.name === exerciseName), places = row ? sheetChoices(row, onDay!, profile, exclusions) : null
  if (!places?.length) return bySoftPreference(weighted)
  // THE PLACE'S OWN LIST FIRST, as the sheet orders it (never one already on the day), then everything else as above. A stated like still leads.
  const there = new Set(onDay!.exercises.map(e => e.name)), first = places.filter(e => !there.has(e.name)), named = new Set(first.map(e => e.name))
  return bySoftPreference([...first.map(e => weighted.find(c => c.exercise.name === e.name) ?? { exercise: e, note: '', offStyle: false }), ...weighted.filter(c => !named.has(c.exercise.name))])
}

/**
 * THE SAME MOVEMENT FIRST, then the same side of the body's balance (a row for a pulldown, a squat for a lunge), then the rest,
 * the list's own order inside each: for a road that takes the first of a list nobody is reading. Its order for a person
 * CHOOSING is his 18 Sep ruling (a like, then weight) and is untouched.
 */
export function sameMovementFirst(outgoingName: string, list: ReplacementCandidate[], profile: UserProfile): ReplacementCandidate[] {
  const from = getExerciseEntry(outgoingName)
  if (!from) return list
  const kind = mapMovementPattern(from.movement_pattern)
  // (A version he cannot do yet, offered because nothing of the movement is left, comes after what he can do for the same side of the
  // body and before different work: a ban on a 130 kg beginner's raised pike had put full pike push-ups in his first week.)
  const rank = (e: ExerciseEntry) => {
    const same = e.movement_pattern === from.movement_pattern
    if (!same && (kind === 'isolation' || mapMovementPattern(e.movement_pattern) !== kind)) return 4
    return (heldBackNow(e, profile) ? 2 : 0) + (same ? 0 : 1)
  }
  return list.map((c, i) => ({ c, i, r: rank(c.exercise) })).sort((a, b) => a.r - b.r || a.i - b.i).map(x => x.c)
}

/**
 * What an automatic path picked, and whether the row needs a sentence.
 * `kind` is a fact; the words live with the card that prints them.
 */
export interface AutomaticPick {
  exercise: ExerciseEntry
  /** 'same' pattern and style; 'off_style'; 'nearest' related pattern; 'cross' different work entirely. */
  kind: 'same' | 'off_style' | 'nearest' | 'cross'
  /** The swap list's own explanation for a cross-training pick, when there is one. */
  note: string
}

/**
 * THE ONE PICK AN AUTOMATIC PATH MAKES — an adaptation or a kit change, where
 * nobody is looking at a list.
 *
 * `getReplacementCandidates` is ranked for a person CHOOSING: since 18 Sep
 * 2026 it shows options outside their training style (marked, lower down),
 * and puts anything loaded above anything unloaded whatever its style. Both
 * are rulings about what is SHOWN. Taking `candidates[0]` from that list, as
 * the adaptation did, let an automatic path prescribe work nobody chose
 * (test log H11, 9 Oct 2026) and, when a pattern was empty, fill a triceps
 * slot with a squat (H17).
 *
 * Decided as a CSCS coach, basis recorded in BACKLOG:
 *  - A substitute chosen FOR someone meets the bar an exercise generated for
 *    them meets: same movement pattern and their own style first; the same
 *    pattern outside their style only when their style has nothing; then the
 *    nearest related pattern.
 *  - An ISOLATION slot is never filled from unrelated work. A third squat in
 *    place of a triceps kickback trains nothing the slot was for and adds leg
 *    volume the week did not programme. It is dropped, and the row says so.
 *  - A COMPOUND slot keeps Ashley's 30 Aug 2026 ruling ("swap in different
 *    work" when an injury has emptied the pattern), and the row carries why.
 *  - Variety is a preference, not a rule: a substitute already used elsewhere
 *    this week is taken only when nothing fresh is left, and is never a reason
 *    to drop a slot.
 */
export function pickAutomaticReplacement(
  outgoingName: string,
  poolProfile: UserProfile,
  exclusions: string[],
  /** Already on this day — never picked. */
  onDay: ReadonlySet<string>,
  /** Already brought in elsewhere this week by the same change — avoided where possible. */
  usedThisWeek: ReadonlySet<string> = new Set(),
  /** The day's lifts' patterns (dayLiftPatterns): a warm-up is swapped for one that suits the day. */
  dayPatterns?: string[],
): AutomaticPick | null {
  const outgoing = getExerciseEntry(outgoingName)
  if (!outgoing) return null
  const all = getReplacementCandidates(outgoingName, poolProfile, exclusions, undefined, dayPatterns)
    .filter(c => !onDay.has(c.exercise.name))
  if (all.length === 0) return null

  const nearestPatterns = NEAREST_PATTERN_FALLBACK[outgoing.movement_pattern] ?? []
  const same = all.filter(c => c.exercise.movement_pattern === outgoing.movement_pattern)
  const nearest = all.filter(c => nearestPatterns.includes(c.exercise.movement_pattern))
  const isIsolation = outgoing.mechanics_tier === 'tier3_isolation' || outgoing.movement_pattern.startsWith('isolation_')
  const stage = same.length > 0 ? same : nearest.length > 0 ? nearest : isIsolation ? [] : all
  if (stage.length === 0) return null
  const stageKind: AutomaticPick['kind'] = same.length > 0 ? 'same' : nearest.length > 0 ? 'nearest' : 'cross'

  // Stable: the ranker's order survives inside each band.
  //
  // A REAL STYLE MATCH BEFORE A FLOOR'S (live test, 19 Oct 2026; CSCS, basis in BACKLOG). The strict pool keeps four
  // options per pattern even where the style has fewer, by letting other styles' movements in, and membership of the
  // strict pool is what "on style" means here, so a heavy kettlebell swing let in for a bodybuilder ranked as a
  // bodybuilding movement and beat Romanian Deadlifts. An automatic pick (nobody is choosing) now takes a movement
  // actually tagged with the person's style first. The swap LIST's order is her 18 Sep ruling and is not touched.
  const style = poolProfile.training_style
  const ordered = stage
    .map((c, i) => ({
      c, i, style: c.offStyle ? 1 : 0, tagged: style && !c.exercise.style_tags.includes(style) ? 1 : 0,
      repeat: usedThisWeek.has(c.exercise.name) ? 1 : 0,
      // (Nobody is choosing here, so one he cannot do yet, or a twist on a sore back, comes after everything he can.)
      held: heldBackNow(c.exercise, poolProfile) ? 1 : 0,
    }))
    .sort((a, b) => a.held - b.held || a.style - b.style || a.tagged - b.tagged || a.repeat - b.repeat || a.i - b.i)
  const chosen = ordered[0].c
  return {
    exercise: chosen.exercise,
    kind: stageKind === 'same' && chosen.offStyle ? 'off_style' : stageKind,
    note: chosen.note,
  }
}


/**
 * THE DAY'S OWN WORK, for a leg movement leaving a day that is not about legs (Ashley, 20 Oct 2026, "Work for that day
 * instead"). From the eased pool, in the order the day's name puts its patterns (a press, then a raise, then core on
 * a shoulders day); a movement of the outgoing one's tier first, then one not already brought in this week; never one
 * already on the day; a real style match before a floor's. Null when the day's own work has nothing left to offer,
 * and the slot is then dropped, as any slot with no replacement is.
 */
export function pickDaysOwnWork(
  focus: string,
  outgoing: ExerciseEntry,
  poolProfile: UserProfile,
  exclusions: string[],
  onDay: ReadonlySet<string>,
  usedThisWeek: ReadonlySet<string> = new Set(),
): AutomaticPick | null {
  const patterns = daysOwnPatterns(focus)
  if (patterns.length === 0) return null
  const style = poolProfile.training_style
  const ranked = getConstrainedPool(poolProfile, exclusions)
    .map((e, i) => ({ e, i, p: patterns.indexOf(e.movement_pattern) }))
    .filter(x => x.p >= 0 && x.e.mechanics_tier !== 'primer' && !onDay.has(x.e.name))
    .sort((a, b) =>
      a.p - b.p
      || (a.e.mechanics_tier === outgoing.mechanics_tier ? 0 : 1) - (b.e.mechanics_tier === outgoing.mechanics_tier ? 0 : 1)
      || (usedThisWeek.has(a.e.name) ? 1 : 0) - (usedThisWeek.has(b.e.name) ? 1 : 0)
      || (style && !a.e.style_tags.includes(style) ? 1 : 0) - (style && !b.e.style_tags.includes(style) ? 1 : 0)
      || a.i - b.i)
  const chosen = ranked[0]?.e
  return chosen ? { exercise: chosen, kind: 'cross', note: DAYS_OWN_WORK_NOTE } : null
}

const DAYS_OWN_WORK_NOTE = 'The day\'s own kind of work, in place of a leg movement.'

function parseRepsHigh(reps: string): number | null {
  const range = reps.match(/(\d+)\s*-\s*(\d+)/)
  if (range) return parseInt(range[2], 10)
  const single = reps.match(/^(\d+)/)
  return single ? parseInt(single[1], 10) : null
}

/**
 * Fresh load for a swapped-in exercise — never a carry-over of the outgoing
 * exercise's kg/intensity/per-set fields.
 *
 * - A new main lift (isMainLiftReset) is priced exactly as below, since 29 Nov 2026 (device test B1): it had its own
 *   branch at the full estimate with no log lookup. It keeps only its "new lift — find your working weight" note when
 *   no log on it exists. The old outgoing lift's number is still never trusted: the price is the incoming lift's own.
 * - Every lift prefers logged history on the new exercise itself
 *   (rare immediately after a swap, but real once the trainee has logged a
 *   session on it — e.g. after a previous swap of the same slot) via
 *   getDoubleProgressionRecommendation, falling back to the normal
 *   bodyweight/known-weight estimate when no history exists.
 */
export async function recomputeLoad(
  entry: ExerciseEntry,
  profile: UserProfile,
  intensity: string,
  sets: number,
  reps: string,
  isMainLiftReset: boolean,
  /**
   * True when the week being written is the plan's calibration week. Every
   * unverified weight generation prints that week starts deliberately light
   * (prescribeLoad's calibration conservatism, with its own sentence); a lift
   * swapped in during it is just as unverified, and used to be written at its
   * full estimate — about twice the relative weight of everything around it.
   * Ignored where a logged number exists, which is no longer a guess.
   */
  isCalibrationWeek = false,
  /**
   * The plan being edited HAS a calibration week (2 Nov 2026, docs/plans/swap-load-anchor.md). Every unverified lift
   * that plan prints descends from the calibration price and moves one increment a week (load-prescription.ts, the
   * unverified-ramp rule), so a lift swapped in later with no logged history starts at that price too, not at 100% of
   * the estimate: measured, a swapped-in Dumbbell Shrug at 26 kg beside the plan's own at 12. A plan that skipped
   * calibration never discounted its unverified lifts, and neither does this. Ignored where a logged number exists.
   */
  planCalibrates = false,
  /** See buildReplacementSlot's previousLoadingWeek: with no logged number, step up from it (past the estimate as generation does, to its backstop) or hold it. */
  previousLoadingWeek?: { kg: number; step: boolean; capHeld?: 'backstop' | 'estimate' },
  /**
   * FROM 28 WEEKS PREGNANT, NO NEW HEAVIER WEIGHT: a logged lift is priced at what she LIFTED (the card's anchor,
   * liftedHoldAnchorKg: after a deload, the last loading session before it, never the deload's weight; the lead's R2),
   * never last time plus a step. The plan's context, given only for a week from 28 weeks; the week-to-week hold is the
   * pass's (holdLatePregnancyWeeks).
   */
  holdAtLifted: LatePregnancyHold | null = null,
  /**
   * THE WEEK'S PHASE KEY (phaseOfLabel of its label; the lead's review of W3, item 9, 19 Dec 2026): passed as generation
   * passes it, so a strength or power week's per-set ramp prints on a swapped or banned-in lift too.
   */
  phase?: string,
): Promise<LoadPrescription & { findWeightPrice?: true; fromLog?: true; logUnread?: true }> {
  // A WARM-UP MOVE IS PRICED FROM THE PERSON, as generation prices it (24 Nov 2026, warmup.ts primerPrescription):
  // never the testing week's discount, never its own halved weight read back as last week's.
  if (entry.mechanics_tier === 'primer') return primerPrescription(entry, profile, sets)
  const repHigh = parseRepsHigh(reps)
  let logUnread = false
  let recommendation = null as Awaited<ReturnType<typeof import('./progression-engine').getDoubleProgressionRecommendation>>
  if (profile.id && repHigh != null) {
    const { getDoubleProgressionRecommendation } = await import('./progression-engine')
    // THE CARD'S CONTEXT (the lead's review S1): who is lifting (not known is no catch-up), the sets this slot prescribes
    // (a session cut short holds, L8) and the bottom of its range, so a swapped-in lift moves as the card moves it.
    const low = reps.match(/^(\d+)/)
    recommendation = await getDoubleProgressionRecommendation(profile.id, entry.name, new Date().toISOString().split('T')[0], repHigh,
      { prescribedSets: sets, onReadFail: () => { logUnread = true }, ...(low ? { repRangeLow: parseInt(low[1], 10) } : {}), ...(lifterContextOf(profile) ?? {}) })
  }
  let lifted: { kg: number; afterDeload: boolean; resumeKg?: number } | undefined
  if (holdAtLifted && recommendation?.weightKg != null && recommendation.lastWeightKg != null) {
    const { liftedHoldAnchorKg } = await import('./todays-card-weights')
    lifted = await liftedHoldAnchorKg({ profileId: profile.id, today: holdAtLifted.today, liveWeekPlan: holdAtLifted.liveWeekPlan, mesocycle: holdAtLifted.mesocycle, planCreatedAt: holdAtLifted.planCreatedAt },
      { name: entry.name, reps } as Exercise, { kg: recommendation.lastWeightKg, date: recommendation.lastDate },
      // ONE INPUT WITH THE CARD (B5e, the lead's review): the plan's own number for this lift this week, as the card passes
      // today's printed number; none where the week does not hold it (an incoming lift), as the card with no printed
      // number, so the anchor with nothing readable before the deload is the deload's own weight, the safe side. The
      // engine's answer (recommendation.weightKg) is not the plan's number and is never this input.
      holdAtLifted.liveWeekPlan.flatMap(d => d.exercises).find(e => e.name === entry.name)?.suggested_load_kg ?? undefined)
  }

  // A NEW MAIN LIFT IS PRICED AS EVERY OTHER UNTESTED LIFT IN ITS PLAN (device test, 29 Nov 2026, B1; CSCS, mine).
  // It had its own branch: the full estimate, never his log on the lift, never the plan's testing-week start, so a
  // Smith squat swapped in for a barbell squat printed about 117.5 kg x 9-11 beside the plan's own 80 x 6-8. A lift
  // taking the main slot is the session's heaviest work and the one he has never done on this kit: his log wins; in a
  // plan with a testing week, the light start the plan gave its own untested lifts; else the estimate. The card says
  // to find the working weight this session, as before.
  // A NEVER-LOGGED LIFT IN AN ORDINARY WEEK OF A PLAN THAT TESTS takes the testing week's find-your-weight price (the
  // 2 Nov rule below): a starting guess, so the 28-week hold never records it as her reference (B5e, the lead's F2).
  const findWeightPrice = !isCalibrationWeek && planCalibrates && recommendation?.weightKg == null && previousLoadingWeek == null
  const load = prescribeLoad(entry, profile, {
    targetRpeLabel: intensity,
    isFirstBlock: false,
    sets,
    repRangeLabel: reps,
    phase,
    // A logged number wins; else a held weight holds; else (below) a stepping one steps from last week's.
    forceStartingWeightKg: (recommendation?.weightKg != null
      // After a deload the progression read the deload's session, so the price is the card's own road (F4): its resume
      // for this slot's range, capped at the anchor; otherwise never above what she lifted.
      ? (lifted == null ? recommendation.weightKg : lifted.afterDeload ? Math.min(lifted.resumeKg ?? lifted.kg, lifted.kg) : Math.min(recommendation.weightKg, lifted.kg))
      : undefined) ?? (!isCalibrationWeek && previousLoadingWeek && !previousLoadingWeek.step ? previousLoadingWeek.kg : undefined),
    isCalibrationWeek: isCalibrationWeek || findWeightPrice,
    // A held weight the cap bound (a ban's block crossing, printedClimbCapKg) is held, as generation's own (the lead's third
    // review): only where that held weight is the price (no logged number).
    ...(recommendation?.weightKg == null && !isCalibrationWeek && previousLoadingWeek && !previousLoadingWeek.step && previousLoadingWeek.capHeld
      ? { forcedCapHeld: previousLoadingWeek.capHeld } : {}),
    // His setup lifts, as the plan itself was priced from them when he skipped the testing week (knownWorkingWeightsFor).
    knownWorkingWeights: knownWorkingWeightsFor(profile),
    unverifiedPreviousLoadingWeekKg: recommendation?.weightKg == null && !isCalibrationWeek && previousLoadingWeek?.step ? previousLoadingWeek.kg : undefined,
    // GENERATION'S STEP AND CEILING RULE ON EVERY EDIT ROAD (the lead's review of weekly progression job 1, 18 Dec 2026):
    // stepping from the lift's OWN last week (a swap's or a ban's earlier week), it climbs past the estimate one capped
    // step a week up to the backstop, unless the lifter is one the app may not progress freely (printedCeilingHolds) or
    // it is a carry (its lever is distance). A lift new to the slot (no previous week) keeps the estimate as its ceiling.
    estimateCeiling: !(previousLoadingWeek?.step && entry.movement_pattern !== 'carry' && entry.prescription_type !== 'distance_load'
      && !estimateHolds(profile, entry)),
    // ...and its step is generation's (25 Dec 2026): a lifter held at the estimate steps as everyone else does.
    ownHistory: !!previousLoadingWeek?.step && entry.movement_pattern !== 'carry' && entry.prescription_type !== 'distance_load',
  })
  const priced = isMainLiftReset && recommendation?.weightKg == null
    ? { ...load, basis: `New lift — find your working weight this session, then let it ramp from here. ${load.basis}` }
    : load
  // (Said to the caller, never written on the plan: a price that is his own lifting is no guess to hold to the estimate.)
  if (recommendation?.weightKg != null) return { ...priced, fromLog: true }
  if (logUnread) return { ...priced, logUnread: true }
  return findWeightPrice && priced.starting_weight_kg != null ? { ...priced, findWeightPrice: true } : priced
}

export interface ReplacementProgramming {
  sets: number
  reps: string
  rest: string
  /**
   * The block's tempo for this week ('3-0-1'), or null where the week has
   * none — a deload, or a phase that wants speed. applyReplacement writes it
   * only onto a lift that can use it (isTempoEligible).
   */
  tempo: string | null
}

/**
 * HOW MUCH WORK THE INCOMING EXERCISE DOES IN THIS SLOT, THIS WEEK — decided
 * BEFORE it is priced, because the weight depends on the reps.
 *
 * Test log M32, 9 Oct 2026: banning a band kickback put Overhead Tricep
 * Extension in its place at "3x16-19, ~22kg" — for someone whose heaviest
 * dumbbell is 24kg. Two things were inherited that were never this lift's:
 *   - the REP RANGE, which was the band's. An unloaded movement walks its reps
 *     up every week because reps are all it has; that walked-up range was
 *     handed to a loaded lift. (Measured the same day in the other direction:
 *     a bodyweight step-up took over a walking lunge's 11-13, two reps the
 *     lunge had bought for having a frozen weight, beside 10-12 neighbours.)
 *   - and so the WEIGHT was priced for a range that was not its own.
 *
 * So, decided as a CSCS coach: a replacement is prescribed as that exercise
 * would be prescribed in that place — its own rep bracket for its tier and
 * this person's style, goal and experience, moved by this week's phase, and
 * walked up through the block only where reps are that lift's lever. That is
 * `repRangeForIncomingExercise`, which is the generator's own arithmetic for a
 * lift it rotates into a slot mid-block. Basis: a rep target is part of an
 * exercise's dose, set from what limits THAT movement; carrying a target
 * earned by a different limiting factor prescribes neither.
 *
 * SETS AND REST STAY THE SLOT'S. They are the session's shape — how much of
 * the hour this place gets — and have already been through the week's volume,
 * deload and time-budget passes.
 *
 * A HOLD, CARRY OR INTERVAL keeps its canonical units when the type changes
 * and the slot's own (already this week's) figures when it does not.
 */
export function replacementProgramming(
  slot: Exercise,
  entry: ExerciseEntry,
  profile: UserProfile,
  week: Pick<MesocycleWeek, 'phase_label' | 'week_in_block' | 'is_deload'> & { block_number?: number },
  /**
   * The incoming lift takes the day's MAIN-LIFT slot (device test, 29 Nov 2026, B1; CSCS, mine). A compound taking
   * that place does the main lift's work, at the main lift's reps: a Smith squat in for the barbell squat is the
   * same session's heavy work, and its own accessory bracket (9-11 here, against the slot's 6-8) made it a different
   * session. An isolation or a hold keeps its own prescription.
   */
  takesMainLift = false,
): ReplacementProgramming {
  const incomingType = entry.prescription_type ?? 'reps'
  const typeChanged = incomingType !== (slot.prescription_type ?? 'reps')
  // THE WEEK'S TEMPO, FROM THE WEEK — not from whatever the outgoing lift
  // happened to carry. Carrying it meant the same step-up read "2s down"
  // where it replaced a bodyweight squat and nothing where it replaced a
  // loaded lunge, on the same card. Generation gives every eligible lift the
  // phase's tempo and none on a deload; so does this.
  const phase = Object.values(PHASE_CONFIGS).find(c => c.label === week.phase_label?.trim())?.phase
  const phaseTempo = phase && !week.is_deload ? getPhaseTempo(phase) : null
  const tempo = phaseTempo ? formatTempo(phaseTempo) : null

  if (incomingType !== 'reps') {
    const fixed = typeChanged ? fixedUnitPrescription(entry, profile.session_duration_preference) : null
    if (!fixed) return { sets: slot.sets, reps: slot.reps, rest: slot.rest, tempo }
    // A HOLD COMING IN FOR A REP LIFT takes this week's seconds, the same
    // five-second step generation gives a hold (stepHoldSeconds), and never
    // MORE sets than the place it is taking had — the canonical three would
    // otherwise hand a deload week's two-set slot an extra set.
    const isWorkingHold = incomingType === 'time' && entry.mechanics_tier !== 'primer'
    return {
      sets: isWorkingHold ? Math.min(fixed.sets, slot.sets) : fixed.sets,
      reps: (isWorkingHold ? stepHoldSeconds(fixed.reps, week.week_in_block ?? 1, !!week.is_deload) : null) ?? fixed.reps,
      rest: fixed.rest,
      tempo,
    }
  }
  // A LOADED compound only: a push-up or an air squat in for a barbell lift has no weight to carry the main lift's low
  // reps, so it keeps its own climbing bracket (the review of 29 Nov 2026).
  const compound = (entry.mechanics_tier === 'tier1_compound' || entry.mechanics_tier === 'tier2_compound') && isExternallyLoaded(entry)
  if (takesMainLift && compound && /^\d+(\s*-\s*\d+)?$/.test(slot.reps) && parseInt(slot.reps) >= healthRepFloor(profile)) return { sets: slot.sets, reps: slot.reps, rest: slot.rest, tempo }
  const own = repRangeForIncomingExercise(entry, profile, week, slot.intensity)
  if (own != null) return { sets: slot.sets, reps: own, rest: slot.rest, tempo }
  // THE WEEK'S PHASE COULD NOT BE READ (a plan row saved under a phase name
  // this build no longer has). Said out loud rather than guessed at: the
  // slot's own range if it is a rep count, the conservative middle otherwise —
  // what this function's predecessor did for every swap.
  console.warn(`[replacement] no phase for "${week.phase_label ?? ''}" — ${entry.name} keeps the slot's rep range`)
  const looksLikeRepCount = /^\d+(\s*-\s*\d+)?$/.test(slot.reps)
  return { sets: slot.sets, reps: looksLikeRepCount ? slot.reps : '8-12', rest: slot.rest, tempo: slot.tempo ?? null }
}

/**
 * THE ONE WAY A SLOT IS REPLACED: decide the incoming lift's work, price it
 * for exactly that work, then build the slot.
 *
 * Three steps that four callers each did by hand (swap, ban, injury/kit
 * adaptation, session rebuild), which is how the second could be priced for
 * the outgoing lift's reps. Done in one place so the weight on the slot can
 * never have been worked out for a rep range the slot does not show.
 */
/** Does this plan have a calibration week? The one question the swap pricing asks of the plan. */
export function calibrates(mesocycle: readonly Pick<MesocycleWeek, 'isCalibrationWeek'>[]): boolean {
  return mesocycle.some(w => w.isCalibrationWeek === true)
}

/**
 * THE PRICE OF A LIFT ADDED TO A SESSION (19 Nov 2026, docs/plans/added-lift-price.md). The Exercise screen's add, the
 * coach's confirm and the check all call this, so the number on the card and the number written cannot be worked out
 * two ways.
 *
 * Both routes used to call `recomputeLoad(..., true)`: the new-main-lift branch, which never reads what he has logged
 * on the lift and takes the plan's light start only inside the testing week itself. Measured over 1,218 additions of
 * a lift the plan already held: a median 1.75x the plan's own number, 827 over 1.5x. An addition is priced as a
 * swapped-in accessory is (2 Nov 2026): his log on it wins; else, in a plan with a testing week, the light start every
 * other untested lift in that plan was given; else the estimate.
 */
export async function priceAddedLift(
  entry: ExerciseEntry,
  whose: UserProfile,
  programming: { intensity: string; sets: number; reps: string },
  week: Pick<MesocycleWeek, 'isCalibrationWeek' | 'is_deload' | 'week_number' | 'phase_label'> & { days?: MesocycleWeek['days'] } | undefined,
  mesocycle: readonly (Pick<MesocycleWeek, 'isCalibrationWeek'> & { days?: MesocycleWeek['days'] })[],
  /**
   * FROM 28 WEEKS PREGNANT AN ADDITION HOLDS AS THE CARD DOES (the lead's R4, 12 Dec 2026: the add card quoted 22.5 kg
   * while the card held at 20): the hold's context for this plan (latePregnancyHold), null when she is not pregnant.
   * The week is the day it is added to, so it is late by that week's date, the one reading every road uses.
   */
  hold: LatePregnancyHold | null,
): Promise<LoadPrescription> {
  // (A plan off the session sheet prices its own lifts by it, and so is what he adds: a beginner's hip thrust went in at 17.5 kg beside the plan's own at 50.)
  const profile = pricedFor(whose, mesocycle.filter((w): w is MesocycleWeek => !!w.days))
  const late = !!week && !week.is_deload && weekIsLate(profile, hold, week.week_number)
  const priced = await recomputeLoad(entry, profile, programming.intensity, programming.sets, programming.reps, false, week?.isCalibrationWeek === true, calibrates(mesocycle), undefined, late ? hold : null, phaseOfLabel(week?.phase_label) ?? undefined)
  // The plan already holds it this week at these reps or more: one lift, one weight, unless his own sets say otherwise.
  const held = late || priced.fromLog ? undefined : week?.days?.flatMap(d => d.exercises).find(e => e.name === entry.name && e.suggested_load_kg != null && (parseRepsHigh(e.reps) ?? 0) >= (parseRepsHigh(programming.reps) ?? Infinity))
  return held && entry.mechanics_tier !== 'primer' && held.suggested_load_kg! > (priced.starting_weight_kg ?? 0) ? { ...priced, starting_weight_kg: held.suggested_load_kg!, display: held.suggested_load ?? priced.display, per_set: held.per_set_load ?? null, basis: held.load_guidance ?? priced.basis } : priced
}

/** This effort label, no higher than a health tick allows ("RPE 8-9" is "RPE 7-8"); unchanged without one. */
export function healthEffort<T extends string | undefined>(profile: UserProfile, intensity: T, name: string): T {
  const m = /^RPE (\d+)(?:-(\d+))?(?:, last set (\d+))?$/.exec(intensity ?? ''), entry = getExerciseEntry(name)
  const most = healthSetCeiling(profile, !!entry && isLoadedCompoundEntry(entry))
  if (!m || most == null) return intensity
  const top = Number(m[3] ?? m[2] ?? m[1])
  if (top <= most) return intensity
  // (A harder last set goes first, and the rest may already be inside.)
  if (m[3] && Number(m[2] ?? m[1]) <= most) return intensity!.replace(/, last set.*/, '') as T
  return (m[2] ? `RPE ${Math.min(Number(m[1]), most - 1)}-${most}` : `RPE ${most}`) as T
}

/**
 * THE HEALTH TICK'S DOSE ON DAYS A ROAD COPIED (the review of wave 1, 25 Dec 2026): a block repeated from before the tick
 * held bench presses at 4-6 and RPE 8-9. Each such lift is written again at the floor and the effort, through the one
 * replacement road, so its weight comes down with it. Same week object where nothing was under the floor.
 *
 * ...AND NO WEIGHT NOBODY LIFTED STANDS OVER THE ESTIMATE (27 Dec 2026, the lead's CSCS ruling): a tick made after the plan was written
 * holds the lifter at the estimate (printedCeilingHolds), and a copied row a step past it kept its weight, most often one
 * whose reps and effort were already inside the tick's limits. `plan` is the plan the week came from: a weight he chose
 * for the block is marked on its first week only.
 */
export async function healthDoseOnWeek(given: MesocycleWeek, open: (dayName: string) => boolean, profile: UserProfile, planCalibrates: boolean, hold: LatePregnancyHold | null, plan: readonly MesocycleWeek[]): Promise<MesocycleWeek> {
  if (healthRepFloor(profile) === 0) return given
  return guessesInsideEstimate(await doseOnWeek(given, open, profile, planCalibrates, hold), open, profile, plan)
}
/** What the estimate allows a row at its own reps and effort; null where nothing was printed over it. */
function overEstimate(e: Exercise, profile: UserProfile, week: Pick<MesocycleWeek, 'block_number' | 'phase_label'>): number | null {
  const entry = getExerciseEntry(e.name)
  if (!entry || entry.mechanics_tier === 'primer' || e.tier === 'tier_0_primer' || !e.suggested_load_kg || !/^\d+(\s*-\s*\d+)?$/.test(e.reps) || (e.prescription_type ?? 'reps') !== 'reps') return null
  if (!estimateHolds(profile, entry)) return null
  const top = prescribeLoad(entry, profile, { targetRpeLabel: e.intensity || '', isFirstBlock: week.block_number === 1, sets: e.sets, repRangeLabel: e.reps, phase: phaseOfLabel(week.phase_label) ?? undefined, knownWorkingWeights: knownWorkingWeightsFor(profile) }).starting_weight_kg
  return top != null && e.suggested_load_kg > top ? top : null
}
async function guessesInsideEstimate(week: MesocycleWeek, open: (dayName: string) => boolean, profile: UserProfile, plan: readonly MesocycleWeek[]): Promise<MesocycleWeek> {
  const block = plan.filter(w => w.block_number === week.block_number)
  const his = new Set([...block, week].flatMap(w => w.days.flatMap(d => d.exercises.filter(e => e.weight_set_by_user || e.load_from_log || e.load_source === 'log_forecast' || e.load_source === 'ramp_estimate').map(e => e.name))))
  /** A lighter week comes down by the share its loading weeks did, so it stays the same step down. */
  const share = (name: string) => Math.min(1, ...block.filter(w => !w.is_deload).flatMap(w => w.days.flatMap(d => d.exercises.filter(e => e.name === name).map(e => { const top = overEstimate(e, profile, w); return top == null ? 1 : top / e.suggested_load_kg! }))))
  let changed = false
  const days = await Promise.all(week.days.map(async d => {
    if (!open(d.day)) return d
    const exercises = await Promise.all(d.exercises.map(async e => {
      if (his.has(e.name) || !e.suggested_load_kg) return e
      const kg = week.is_deload ? e.suggested_load_kg * share(e.name) : overEstimate(e, profile, week)
      if (kg == null || kg >= e.suggested_load_kg) return e
      const entry = getExerciseEntry(e.name)!
      // (A log that could not be read is not one that holds nothing: the weight stays until it can be, 27 Dec 2026.)
      const read = await recomputeLoad(entry, profile, e.intensity || '', e.sets, e.reps, false)
      if (read.fromLog || read.logUnread) return e
      const lower = { ...e }
      rebuildLoadForExercise(lower, entry, kg)
      changed = true
      return lower
    }))
    return { ...d, exercises }
  }))
  return changed ? { ...week, days } : week
}
async function doseOnWeek(week: MesocycleWeek, open: (dayName: string) => boolean, profile: UserProfile, planCalibrates: boolean, hold: LatePregnancyHold | null): Promise<MesocycleWeek> {
  const floor = healthRepFloor(profile)
  // A LIFT UNDER THE REP FLOOR, or a counted lift over the effort, is written again at the dose. A HOLD OR A CARRY OVER THE
  // EFFORT keeps its seconds or metres and is eased by its label (the second review, 25 Dec 2026: a repeated block still held a
  // loaded carry and long planks at effort 8-9). A warm-up is never a working effort.
  const counted = (e: Exercise) => (e.prescription_type ?? 'reps') === 'reps' && /^\d+(\s*-\s*\d+)?$/.test(e.reps)
  const over = (e: Exercise) => e.tier !== 'tier_0_primer' && healthEffort(profile, e.intensity, e.name) !== e.intensity
  // (RPE 7-8 on a loaded compound under the tighter ceiling, 28 Dec 2026, is said easier and keeps its weight here: a guess comes down to its
  // estimate next, guessesInsideEstimate, and a weight she lifted or chose stays.)
  const far = (e: Exercise) => over(e) && Number(/(\d+)(?!.*\d)/.exec(e.intensity ?? '')?.[1] ?? 0) > HEALTH_SET_RPE_CEILING
  const under = (e: Exercise) => counted(e) && e.tier !== 'tier_0_primer' && (parseInt(e.reps) < floor || far(e))
  const wrong = (e: Exercise) => under(e) || over(e)
  const eased = (d: WorkoutDay) => cardioInsideHealth(d, profile)
  if (!week.days.some(d => open(d.day) && (d.exercises.some(wrong) || eased(d) !== d))) return week
  const days = await Promise.all(week.days.map(async given => {
    if (!open(given.day)) return given
    const d = eased(given)
    if (!d.exercises.some(wrong)) return d
    const exercises = await Promise.all(d.exercises.map(async e => {
      const entry = under(e) ? getExerciseEntry(e.name) : undefined
      if (!entry) return over(e) ? { ...e, intensity: healthEffort(profile, e.intensity, e.name) } : e
      // THE SAME LIFT KEEPS ITS OWN WEIGHT, AT ITS NEW REPS: priced as a replacement, a bench the plan had taken to 35 kg came
      // back at the empty bar. What the plan printed, read as a max, at the new reps and effort, and never above what it was.
      // (A lift with a log is priced off the log, as every replacement is.)
      const atReps = replacementProgramming({ ...e, intensity: healthEffort(profile, e.intensity, e.name) }, entry, profile, week, false).reps
      const max = e.suggested_load_kg ? impliedMaxKg(e.suggested_load_kg, e.reps, e.intensity) : null
      const kg = max == null ? null : weightForMaxKg(max, atReps, healthEffort(profile, e.intensity, e.name))
      const keeps = kg == null ? undefined : { kg: Math.min(kg, e.suggested_load_kg!) / (week.is_deload ? DELOAD_LOAD_FRACTION : 1), step: false }
      const built = await buildReplacementSlot(e, entry, profile, week, false, planCalibrates, keeps, hold)
      return { ...built, substitution: e.substitution, ...(e.superset_label ? { superset_label: e.superset_label } : {}), ...(e.swapped_for ? { swapped_for: e.swapped_for } : {}), ...(e.added_by_person ? { added_by_person: true } : {}), ...(e.stands_in_for ? { stands_in_for: e.stands_in_for } : {}) }
    }))
    return { ...d, exercises }
  }))
  return { ...week, days }
}

export async function buildReplacementSlot(
  slot: Exercise,
  entry: ExerciseEntry,
  profile: UserProfile,
  week: Pick<MesocycleWeek, 'phase_label' | 'week_in_block' | 'is_deload' | 'isCalibrationWeek' | 'week_number'>,
  isMainLiftReset: boolean,
  /** The plan being edited has a calibration week: see recomputeLoad. Every caller holds the plan and says so. */
  planCalibrates: boolean,
  /**
   * The weight this same swap wrote in the loading week before this one (a whole-block swap, written week by week), and
   * whether this lift climbs by weight (swapStepsLoad). With no logged number, this week steps up from it as
   * generation's unverified ramp does, or holds it while the reps climb, rather than restarting at the calibration
   * price; and a deload is 70% of it. Undefined for a one-off edit, which prices as before.
   */
  previousLoadingWeek: { kg: number; step: boolean; reps?: string; capHeld?: 'backstop' | 'estimate'; /** A weight of his own carried in, never to be re-priced. */ his?: true } | undefined,
  /**
   * THE LATE-PREGNANCY HOLD'S CONTEXT for this plan (latePregnancyHold; null when she is not pregnant). Required, so no
   * road can leave it out: the week's date is read from the plan start, the one answer (the lead's R1).
   */
  hold: LatePregnancyHold | null,
): Promise<Exercise> {
  // (A plan made before a health tick, or by an older engine, can hand a slot over at RPE 8-9: capped before it is priced.)
  slot = { ...slot, intensity: healthEffort(profile, slot.intensity, entry.name) }
  const programming = replacementProgramming(slot, entry, profile, week, isMainLiftReset)
  // FROM 28 WEEKS PREGNANT THE WEIGHTS HOLD, ON EVERY ROAD THAT WRITES A REPLACEMENT (the lead's reviews of batch 1; his
  // "yes fix all four", 21 Nov 2026): a swap, a ban, a temporary ease-off, a rebuild, a ceiling change and a session
  // rebuild all build their lift here. A logged lift is held at what she LIFTED (never last time plus a step); that a
  // week never rises above the loading week before it, and a deload stays 70% of it, is the pass every road ends with
  // (holdLatePregnancyWeeks), not this slot's: one week alone cannot see the weeks around it.
  const late = !week.is_deload && weekIsLate(profile, hold, week.week_number)
  // A PLACE ON A DAY FROM THE SESSION SHEET: the sheet's reps and weight for the new lift (blueprint-edit.ts). Only where nothing of his is carried in.
  if (BLUEPRINTS_IN_BUILD && slot.slot && !previousLoadingWeek?.his) {
    const row = await sheetRow(slot, entry, profile, week, late || (!!profile.plan_week?.late), reps => recomputeLoad(entry, profile, slot.intensity || '', slot.sets, reps, false, week.isCalibrationWeek === true, planCalibrates, undefined, late ? hold : null, phaseOfLabel(week.phase_label) ?? undefined))
    if (row) return { ...applyReplacement(slot, entry, row.load, profile, { sets: slot.sets, reps: row.reps, rest: row.rest, tempo: null }), ...(row.climb_from ? { climb_from: row.climb_from } : {}) }
  }
  const priceAt = (reps: string, previous = previousLoadingWeek) => recomputeLoad(entry, profile, slot.intensity || '', programming.sets, reps, isMainLiftReset, week.isCalibrationWeek === true, planCalibrates, week.is_deload ? undefined : previous, late ? hold : null, phaseOfLabel(week.phase_label) ?? undefined)
  let fresh = await priceAt(programming.reps)
  // A WEIGHT HELD WHILE THE REPS CLIMB STAYS INSIDE THE ESTIMATE for a lifter held at it, as generation's does (insideEstimate).
  // Never one priced from his own log: he has lifted it, so its reps climb as anyone's do (27 Dec 2026).
  const was = week.is_deload || week.isCalibrationWeek || previousLoadingWeek?.step ? undefined : previousLoadingWeek
  if (was?.reps && !fresh.fromLog && fresh.starting_weight_kg != null && fresh.starting_weight_kg === roundToPlate(was.kg, loadingMode(entry))
    && estimateHolds(profile, entry)) {
    const kept = insideEstimate(entry, profile, programming.reps, parseInt(was.reps), fresh.starting_weight_kg,
      { targetRpeLabel: slot.intensity || '', isFirstBlock: false, sets: programming.sets, phase: phaseOfLabel(week.phase_label) ?? undefined, knownWorkingWeights: knownWorkingWeightsFor(profile) })
    if (kept?.reps) programming.reps = kept.reps
    if (kept) fresh = await priceAt(programming.reps, { ...was, kg: kept.reps ? was.kg : kept.topKg, capHeld: 'estimate' })
  }
  // A DELOAD STAYS A DELOAD. recomputeLoad prices a lift at its full working
  // weight whatever the week, so a swap made "for the rest of the block" used
  // to write the recovery week at the same weight as the weeks before it —
  // with the deload's eased-up reps on top, which made it the hardest week of
  // the block for that one lift. Generation already has the rule for a slot
  // whose exercise changed and so has no week-3 number to take 70% of: 70% of
  // the fresh estimate at this week's own reps and effort (exercise-plan.ts,
  // "NO WEEK-3 ANCHOR FOR THIS SLOT, AND A DELOAD MUST STILL BACK OFF"). Same
  // rule, same fraction, and prescribeLoad's own rounding holds it at the
  // lightest thing that exists where 70% lands under it.
  const load = week.is_deload && fresh.starting_weight_kg != null && entry.mechanics_tier !== 'primer'
    ? prescribeLoad(entry, profile, {
        targetRpeLabel: slot.intensity || '',
        isFirstBlock: false,
        sets: programming.sets,
        repRangeLabel: programming.reps,
        phase: phaseOfLabel(week.phase_label) ?? undefined,
        // Off the LAST LOADING WEEK where this swap wrote one, as generation backs a deload off its week 3; off the
        // fresh estimate otherwise (a one-off edit of a deload week).
        forceStartingWeightKg: (previousLoadingWeek?.kg ?? fresh.starting_weight_kg) * DELOAD_LOAD_FRACTION,
      })
    : fresh
  const built = applyReplacement(slot, entry, load, profile, programming)
  // Marked so the 28-week hold reads past it (F2); a later week priced from it (a step) is the plan's ordinary guess.
  return !week.is_deload && fresh.findWeightPrice ? { ...built, find_weight_price: true } : built
}

/**
 * Rebuilds an Exercise slot around a NEW movement — every load/tier/pattern
 * field recomputed, programming (sets/reps/rest) carried over from the slot
 * being replaced.
 *
 * A primer-tier replacement (getSmartReplacements/getReplacementCandidates
 * never exclude primers — a same-tier candidate scores highest, so a swap or
 * ban can land one here same as any other movement) must stay submaximal and
 * un-scaled, exactly like every generation-time construction site already
 * enforces via an isPrimer guard. Without this, `load` (still a real
 * prescribeLoad result computed by the caller for every replacement,
 * regardless of tier) got written straight through — a warm-up movement
 * ending up with a genuine working-weight number while `intensity` was left
 * however the OUTGOING (possibly non-primer) slot had it, e.g. a live report
 * of Kettlebell Swings prescribed 88kg under an "RPE"-less label. `intensity`
 * is the one field this function otherwise never touches (it's carried via
 * the `...slot` spread) — a primer needs it forced, since the outgoing slot
 * may not have been a primer at all.
 */
export function applyReplacement(
  slot: Exercise,
  entry: ExerciseEntry,
  load: LoadPrescription,
  profile?: Pick<UserProfile, 'session_duration_preference' | 'training_experience'>,
  /**
   * The incoming exercise's OWN sets/reps/rest for this week, from
   * `replacementProgramming` — and the same object the caller priced `load`
   * with. Every replacement path passes it (see `buildReplacementSlot`, which
   * is the only place the three steps are done, in order). Left out only by
   * the ADD path, which has no outgoing exercise: an addition copies a peer's
   * programming on purpose (session-edit.ts, Ashley's 13 Sep 2026 ruling).
   */
  programmingIn?: ReplacementProgramming,
): Exercise {
  const isPrimer = entry.mechanics_tier === 'primer'
  const loadFields = resolveLoadFields(entry, isPrimer, load)

  // A slot's prescription UNITS belong to the exercise in it, not to whatever
  // was there before. Inheriting them is the same defect class as inheriting
  // a load: swapping Farmer's Walk (distance_load, '40m') for Dumbbell Rows
  // left "40m" on a rep-counted lift, and the reverse left "8-12" on a
  // measured carry. Only re-derived when the TYPE actually changes — a
  // reps->reps swap keeps the block's own rep prescription, which is correct
  // and is what the generator's own rotation path already does.
  const typeChanged = (entry.prescription_type ?? 'reps') !== (slot.prescription_type ?? 'reps')
  // Into a fixed-unit type (hold / carry / intervals): the canonical
  // prescription for that unit, shared with the generator so the two can't
  // drift. Into 'reps' (the one type whose range genuinely depends on
  // style/experience/goal, none of which this pure function has): keep the
  // slot's own range if it IS a rep count, and fall back to a conservative
  // middle range only when the inherited string is in the wrong units
  // entirely (e.g. '40m' left behind by a carry).
  const REPS_FALLBACK = { sets: slot.sets, reps: '8-12', rest: slot.rest }
  const looksLikeRepCount = /^\d+(\s*-\s*\d+)?$/.test(slot.reps)
  const fixedUnits = !typeChanged
    ? null
    : fixedUnitPrescription(entry, profile?.session_duration_preference) ?? (looksLikeRepCount ? null : REPS_FALLBACK)
  const programming = programmingIn ?? fixedUnits ?? { sets: slot.sets, reps: slot.reps, rest: slot.rest }

  // BUILT, NOT COPIED. Rewritten 9 Oct 2026.
  //
  // This used to be `{ ...slot, <the fields somebody remembered to reset> }`,
  // and it leaked a field of the outgoing exercise four separate times — a
  // working load onto a primer, then prescription units, the ramp block and
  // the assistance figure, then (on a tester's plan) the tempo: "2s down ·
  // drive up" printed on a Kettlebell Swing and on a timed Spanish Squat hold.
  // Reading the type that day found three more riding along that nobody had
  // reported: `load_hold` and `rep_bump` (why the OUTGOING weight was stuck,
  // and the rep it bought for being stuck) and `load_source` (a reported
  // working weight's provenance sitting on a lift nobody has reported).
  //
  // Each fix cleared one more field, which is exactly the shape that
  // guarantees a next one: every optional field added to Exercise was carried
  // across a swap by default, and stayed until someone was bitten. So the
  // default is now the other way round. Every field below is written here on
  // purpose, from one of three sources, and a field this object does not name
  // DOES NOT EXIST on the result:
  //   - the INCOMING exercise (what it is),
  //   - its own load prescription (what it weighs, and why),
  //   - the slot's PROGRAMMING (how much work this place in the session is).
  // `test:slot-replacement` §9 holds it with a field the type does not have.
  const replaced: Exercise = {
    // --- what it is: the incoming exercise ---
    id: entry.id,
    name: entry.name,
    prescription_type: entry.prescription_type,
    movement_pattern: mapMovementPattern(entry.movement_pattern),
    tier: mapTier(entry.mechanics_tier),
    fatigue_cost: deriveFatigueCost(entry),
    // The named alternative was the OUTGOING exercise's, and a superset pair
    // was chosen for the lift that just left.
    substitution: '',

    // --- how much work this place in the session is: the slot ---
    sets: programming.sets,
    reps: programming.reps,
    rest: programming.rest,
    // A PRIMER'S EFFORT IS FORCED, not inherited — the outgoing slot may not
    // have been a primer at all (see the doc comment above).
    intensity: isPrimer ? 'Light — movement prep' : slot.intensity,

    // --- what it weighs: its own prescription ---
    // A PRIMER THAT NEEDS A BELL GETS ITS NUMBER — Ashley's ruling, 18 Sep
    // 2026, after swapping in Kettlebell Swings and being shown nothing.
    // Generation does the same thing at its own two sites; this stays in step
    // with them deliberately, because a swap must leave the plan in the state
    // generation would have produced.
    suggested_load: loadFields.suggested_load,
    suggested_load_kg: loadFields.suggested_load_kg,
    per_set_load: loadFields.per_set_load,
    // WHERE THE NUMBER CAME FROM IS PART OF THE NUMBER. The old spread carried
    // the outgoing lift's `load_source` and this site wrote none of its own,
    // so a lift swapped in for a squat somebody had reported read
    // 'known_weight' — the screen's "from the weight you told me" — over a
    // pure estimate. resolveLoadFields already withholds it from a primer.
    load_source: loadFields.load_source,
    load_guidance: isPrimer ? 'Stay light and controlled. This is preparation, not a working set.' : load.basis,
    // And what, if anything, is holding it there — the incoming prescription's
    // own answer. The generator's two extra values ('matched',
    // 'unaffordable_step') are decisions about a lift across a block and are
    // never true of one that has just arrived.
    ...(isPrimer || !load.hold ? {} : { load_hold: load.hold }),
    // (A place on a day from the session sheet stays that place, and its pair.)
    ...(slot.slot ? { slot: slot.slot, ...(slot.superset_label ? { superset_label: slot.superset_label } : {}), ...((slot.in_main_place || slot.tier === 'tier_1_primary') && mapTier(entry.mechanics_tier) !== 'tier_1_primary' ? { in_main_place: true as const } : {}) } : {}),
  }

  // TEMPO BELONGS TO THE LIFT THAT CAN USE IT. It is the block's lever for a
  // rep-counted lift with no weight to add, so the block's value is written
  // only when the INCOMING exercise is one of those — asked of the slot as it
  // now stands, with generation's own rule. A hold has no reps to slow, a
  // loaded lift has its weight for a lever, and a swing has no lowering phase
  // to control. Never invented: a week with no tempo (a deload, a power
  // block) writes none.
  //
  // WHICH tempo: the week's own when the caller knows the week (every
  // replacement path — see replacementProgramming), and the template slot's
  // when it does not (the ADD path, which copies a peer from the same day and
  // so the same week).
  const blockTempo = programmingIn ? programmingIn.tempo : slot.tempo
  if (blockTempo && isTempoEligible(entry, replaced, profile?.training_experience)) {
    replaced.tempo = blockTempo
  }

  // DELIBERATELY ABSENT, each for a reason the old code spelled out one field
  // at a time and the list above now makes true by construction:
  //   superset_label   the pairing was built for the lift that left
  //   ramp_up          a per-set kg ladder for ONE lift; the day-level warm-up
  //                    pass (settleWeek) rebuilds it for this one
  //   suggested_assistance_kg / assistance_ready_to_graduate
  //                    only an assisted machine has them
  //   suggested_added_load_kg
  //                    a belt weight for the four lifts that take one
  //   selection_note   why the OUTGOING exercise won its comparison
  //   block_hold_note  the outgoing lift's stall across the last block
  //   rep_bump / distance_bump
  //                    what the frozen-weight lever did for the outgoing lift
  return replaced
}

// clearOrphanedSupersetLabels MOVED to settle-week.ts on 13 Sep 2026 and is
// re-exported here so its several importers did not all have to change. It had
// to move: the shared tail calls it, and this file now calls the shared tail,
// which would otherwise be an import cycle between the two.
export { clearOrphanedSupersetLabels } from './superset-labels'
import { settleWeek, settleWeekTypes } from './settle-week'
import { clearOrphanedSupersetLabels } from './superset-labels'
import { equipmentTierFor } from './kit-list'
import { rebuildLoadForExercise, latePregnancyHold, weekIsLate, holdLatePregnancyWeeks, type LatePregnancyHold } from './late-pregnancy-hold'
import { getAppNow, getLocalDateString } from './dev-clock'
import { withWorkingLoadKg } from './progression-engine'

export function isMainLiftSlot(ex: Pick<Exercise, 'tier'> | undefined): boolean {
  return ex?.tier === 'tier_1_primary'
}

export interface SwapExerciseParams {
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  currentWeekNumber: number
  dayName: string
  exIndex: number
  newExercise: ExerciseEntry
  scope: SwapScope
  /** The plan's start as every screen reads it (App's planCreatedAt): the late-pregnancy hold dates its weeks from it. */
  planCreatedAt: string | null | undefined
}

/**
 * 'today': patches this one (week, day, slot) only — every other week,
 * including this same day next week, is untouched, so the swap reverts on
 * its own and the original lift's progression baseline (tracked at
 * generation time, independent of this edit) just continues from wherever
 * it last logged.
 *
 * 'permanent': patches the same slot across every remaining week of the
 * CURRENT BLOCK (this week onward, same block_number) — future blocks
 * rotate normally from the original base plan, untouched. Each touched
 * week gets its own fresh, independently recomputed load rather than an
 * attempt to replay the block's baseline+increment ramp retroactively —
 * still real numbers, still never a carry-over from the outgoing exercise,
 * just not a perfect reconstruction of Part 1's ramp for an ad-hoc mid-block
 * edit.
 */
export async function swapExerciseInMesocycle(params: SwapExerciseParams): Promise<MesocycleWeek[]> {
  setDumbbellRack(params.profile)
  const { mesocycle, currentWeekNumber, dayName, exIndex, newExercise, scope, planCreatedAt } = params, profile = pricedFor(params.profile, mesocycle)
  const hold = latePregnancyHold(profile, mesocycle, planCreatedAt)
  // A NEAR-COPY GOES IN WHEN HE PICKS IT (his ruling 28 Nov 2026, "Yes, with a note", reversing 3 Nov's "Searchable,
  // log-only" for swaps): priced from its parent, whose fields it carries. The coach's swap still refuses one in its own
  // client and executor until its half is built; the generator never picks one.
  const currentWeek = mesocycle.find(w => w.week_number === currentWeekNumber)
  const currentDay = currentWeek?.days.find(d => d.day === dayName)
  const oldSlot = currentDay?.exercises[exIndex]
  if (!currentWeek || !oldSlot) return mesocycle

  const isMainLift = isMainLiftSlot(oldSlot)
  // ONLY THE WEEKS THAT STILL HOLD THE LIFT BEING SWAPPED (QA walk, 10 Nov 2026): an accessory rotates mid-block, and
  // writing the slot by position alone overwrote the plan's own week-3 pick, a lift she never swapped. The swap
  // sheet's "until" line reads the same weeks (blockSwapWeeks), so the two cannot disagree.
  const targetWeekNumbers = scope === 'today' ? [currentWeekNumber] : blockSwapWeeks(mesocycle, currentWeekNumber, dayName, exIndex)
  const planCalibrates = calibrates(mesocycle)

  // IN ORDER, because each week's weight follows the one before it. A whole-block swap of a lift with no logged number
  // in a plan that calibrates used to sit at the calibration price in EVERY week (half the estimate for an
  // intermediate), while the plan's own unverified lifts climb one step a loading week toward the estimate. The swapped
  // lift now climbs the same way (CSCS, 10 Nov 2026: progressive overload, never past the estimate), and its deload is
  // 70% of the last loading week, as generation does it.
  const replacedByWeek = new Map<number, MesocycleWeek>()
  let previousLoadingKg: number | undefined, previousReps: string | undefined
  for (const weekNumber of [...targetWeekNumbers].sort((a, b) => a - b)) {
    const week = mesocycle.find(w => w.week_number === weekNumber)
    const day = week?.days.find(d => d.day === dayName)
    const slot = day?.exercises[exIndex]
    if (!week || !day || !slot) continue

    // HER CHOICE IS RECORDED ON THE ROW (swapped_for), so a rebuild of these weeks can carry it through. A swap of
    // a swap keeps the name of the lift she first moved away from.
    // FROM 28 WEEKS PREGNANT THE WEIGHTS HOLD on a swap's later weeks too (B5, the lead's item 7; his "yes fix all four",
    // 21 Nov 2026): the printed plan holds every lift from 28 weeks (exercise-plan.ts, the same week-date reading), and a
    // whole-block swap climbed a step a loading week past it. A week from 28 weeks never steps and never rises above the
    // week before it, logged number or not, and the first late week is held at what she LIFTED; the deload is still 70%
    // of it. The lifted anchor is buildReplacementSlot's and the week-to-week hold the pass at the end (holdLatePregnancyWeeks).
    const previous = previousLoadingKg != null
      ? { kg: previousLoadingKg, reps: previousReps, step: swapStepsLoad(newExercise, profile, week, slot.intensity, isMainLift) }
      : undefined
    const built = await buildReplacementSlot(slot, newExercise, profile, week, isMainLift, planCalibrates, previous, hold)
    const replaced: Exercise = { ...built, swapped_for: slot.swapped_for ?? slot.name }
    // A press swapped into an isolation slot goes in with the compounds (withCompoundPlaced, 30 Nov 2026).
    const exercises = withCompoundPlaced(clearOrphanedSupersetLabels(
      day.exercises.map((e, i) => (i === exIndex ? replaced : e))
    ), exIndex, slot.name)
    const days = week.days.map(d => (d.day === dayName ? { ...d, exercises } : d))
    // THE SHARED TAIL, added 13 Sep 2026. A swap used to end here, re-running
    // none of the passes that keep a day sane — and applyReplacement above
    // CLEARS the incoming lift's ramp (see its comment), so the day shipped
    // with a warm-up still preparing for the exercise that just left. BACKLOG's
    // 11 Sep entry named this as the next job and it sat open until now.
    // A JUST-TODAY SWAP MOVES NO OTHER DAY (gym dry run, 28 Nov 2026): "Only this session changes" is what the button
    // promises, and the week-balance pass had trimmed a set off another day (one already gone, in the walk). One session
    // that reverts next week is not worth re-balancing a week for (CSCS, mine; the addition's rule of 7 Nov 2026). The
    // whole-block swap keeps the pass: it changes the shape of every week it reaches.
    const settled = settleWeek({ ...week, days }, dayName, profile, { weekBalance: scope !== 'today' }).week
    replacedByWeek.set(weekNumber, settled)
    // NEXT WEEK STEPS FROM THE WEIGHT THIS WEEK SHOWS (1 Dec 2026): the day's passes can lower the row after it is
    // priced (load coherence), and stepping from the unsettled number printed a Single-Arm Dumbbell Bench Press at
    // 14 kg then 18 kg, two steps in one week. Read back by name: the compound placement can move the row.
    const shown = settled.days.find(d => d.day === dayName)?.exercises.find(e => e.name === replaced.name)?.suggested_load_kg
    if (!week.is_deload && typeof shown === 'number' && shown > 0) { previousLoadingKg = shown; previousReps = replaced.reps }
  }
  // The pass writes only the days this swap wrote (a day trained, a week before today's: never).
  return holdLatePregnancyWeeks(mesocycle.map(week => replacedByWeek.get(week.week_number) ?? week), profile, hold,
    (weekNumber, day) => !(replacedByWeek.has(weekNumber) && day === dayName))
}

/**
 * DOES A SWAPPED-IN LIFT CLIMB BY WEIGHT, or hold its weight while its reps climb? Generation's own rule (exercise-plan,
 * `rampLoad`): weight moves where the goal progresses by load, or for a main lift or a carry, and only when one real
 * step of the implement is affordable; otherwise the weight holds and the reps carry the progression. The rep half is
 * already decided for an incoming lift (repRangeForIncomingExercise), so this asks THAT function rather than repeating
 * its arithmetic: where its reps climb across the block the weight holds, and where they do not the weight climbs.
 * The two can never disagree, which a second copy did on its first run (10 Nov 2026: judged against the discounted
 * week-1 price, a dumbbell bench neither climbed by weight nor by reps).
 */
export function swapStepsLoad(entry: ExerciseEntry, profile: UserProfile, week: Pick<MesocycleWeek, 'phase_label'>, intensity?: string, takesMainLift = false): boolean {
  if (!isExternallyLoaded(entry)) return false
  // A LOADED LIFT IN THE MAIN SLOT does the main lift's reps (replacementProgramming), which hold across the block, so
  // its weight climbs as the main lift's does; asking its own bracket would hold both (the review of 29 Nov 2026).
  if (takesMainLift && (entry.mechanics_tier === 'tier1_compound' || entry.mechanics_tier === 'tier2_compound')) return true
  const isCarry = entry.movement_pattern === 'carry'
  const policy = getGoalPolicy((profile.fitness_goal || 'hypertrophy') as Parameters<typeof getGoalPolicy>[0])
  // A LOADED COMPOUND STEPS WHATEVER THE GOAL (17 Dec 2026), as generation's rampLoadCandidate does.
  if (!(policy.progressionEmphasis === 'load' || isCarry || entry.mechanics_tier === 'tier1_compound' || entry.mechanics_tier === 'tier2_compound')) return false
  const at = (n: number) => repRangeForIncomingExercise(entry, profile, { phase_label: week.phase_label, week_in_block: n, is_deload: false }, intensity)
  return at(1) === at(3)
}

export interface BanExerciseParams {
  mesocycle: MesocycleWeek[]
  profile: UserProfile
  bannedName: string
  /** Must already include bannedName — used to keep the replacement pick from re-suggesting anything else the trainee has banned. */
  exclusions: string[]
  /**
   * Plan rows already trained (plan-guard's rule 1), which the ban leaves as
   * they are: the record of what was done. Runs 3-4, M35: banning an exercise
   * after a session rewrote that finished day, and Home then named an
   * exercise that was never in it. Null only where nobody has trained on the
   * plan (gates, the dev audit); the app's callers load the real guard.
   */
  isProtected: DayGuard | null
  /** The plan's start as every screen reads it: the late-pregnancy hold dates its weeks from it (the lead's R1). */
  planCreatedAt: string | null | undefined
}

/**
 * Removes `bannedName` everywhere it appears in the persisted mesocycle —
 * every week, every block, not just the current one, since a ban means
 * "never again," not "not for the rest of this block." Each occurrence gets
 * a live constraint-filtered replacement (same pool/ranking as a manual
 * swap, auto-picking the top candidate) with a fresh load. If no valid
 * substitute exists in the pool for that day, the slot is dropped rather
 * than keeping the banned exercise around.
 */
export async function banExerciseFromMesocycle(params: BanExerciseParams): Promise<MesocycleWeek[]> {
  setDumbbellRack(params.profile)
  const { mesocycle, bannedName, exclusions, isProtected, planCreatedAt } = params, profile = pricedFor(params.profile, mesocycle)
  const lowerBanned = bannedName.toLowerCase()
  const hold = latePregnancyHold(profile, mesocycle, planCreatedAt)

  // IN ORDER, as the swap is (the lead's review, 18 Dec 2026): each week's replacement steps from the weight it showed the
  // loading week before, so a ban in block 4 climbs as generation's own weeks do instead of printing the estimate (or the
  // testing week's price) flat in every week. Keyed by the replacement lift; a new block re-reads its reps through the max.
  const previousByLift = new Map<string, { kg: number; reps: string; intensity: string; block: number; week: number }>()
  const ordered = [...mesocycle].sort((a, b) => a.week_number - b.week_number)
  const banned = new Map<number, MesocycleWeek>()
  for (const week of ordered) banned.set(week.week_number, await banWeek(week))
  return holdLatePregnancyWeeks(mesocycle.map(w => banned.get(w.week_number) ?? w), profile, hold, (weekNumber, day) => isProtected?.(weekNumber, day) ?? false)

  async function banWeek(week: MesocycleWeek): Promise<MesocycleWeek> {
    // Every day of a week steps from LAST week's figure, never from a day earlier in the same week.
    const lastWeek = new Map(previousByLift)
    // WHICH DAYS THIS WEEK ACTUALLY CHANGED. A ban can land on several days of
    // one week, and the shared tail settles one day at a time, so the names are
    // collected rather than assumed to be a single day.
    const touched: string[] = []
    const days = await Promise.all(week.days.map(async day => {
      const idx = day.exercises.findIndex(e => e.name.toLowerCase() === lowerBanned)
      if (idx === -1) return day
      if (isProtected?.(week.week_number, day.day)) return day
      touched.push(day.day)

      const oldSlot = day.exercises[idx]
      const alreadyUsedInDay = new Set(day.exercises.filter((_, i) => i !== idx).map(e => e.name))
      // Read for THIS week's block and dates (forWeek), and the same movement before a different one: a ban takes the exercise he
      // named, never the week's last row or hinge while another he may do exists.
      const inWeek = forWeek(profile, week, planCreatedAt)
      const all = getReplacementCandidates(bannedName, inWeek, exclusions, undefined, dayLiftPatterns(day.exercises.map(e => e.name)))
        .filter(c => !alreadyUsedInDay.has(c.exercise.name))
      const ordered = sameMovementFirst(bannedName, all, inWeek)
      // A version he cannot do yet only where the week would otherwise lose that side of the body; else the slot comes out, as the card says.
      const sideOf = (n: string) => { const x = getExerciseEntry(n); return x && x.mechanics_tier !== 'primer' ? mapMovementPattern(x.movement_pattern) : null }
      const sideStays = week.days.some(d => d.exercises.some(e => e.name.toLowerCase() !== bannedName.toLowerCase() && sideOf(e.name) === sideOf(bannedName)))
      const candidates = sideStays ? ordered.filter(c => !heldBackNow(c.exercise, inWeek)) : ordered

      const place = sheetPick(oldSlot, day, inWeek, exclusions, new Set(week.days.flatMap(d => d.exercises.map(e => e.name))))
      if (place === null || (place === undefined && candidates.length === 0)) {
        return { ...day, exercises: clearOrphanedSupersetLabels(day.exercises.filter((_, i) => i !== idx)) }
      }

      const replacement = place ?? candidates[0].exercise
      const was = lastWeek.get(replacement.name)
      const sameBlock = was != null && was.block === (week.block_number ?? 1)
      // Into a new block the weight carries through its max, under generation's own cap (printedClimbCapKg: the estimate
      // plus the backstop, or the estimate for a lifter who may not progress freely), one function for both roads.
      // A WEEK THE CAP BINDS rounds DOWN to the plate and is held (capToPlateKg; the lead's third review), as generation's.
      let capHeld: 'backstop' | 'estimate' | undefined
      const carriedKg = was == null ? null : sameBlock ? was.kg
        : (() => {
            const m = impliedMaxKg(was.kg, was.reps, was.intensity)
            const kg = m == null ? null : weightForMaxKg(m, oldSlot.reps, oldSlot.intensity)
            const fresh = prescribeLoad(replacement, profile, { targetRpeLabel: oldSlot.intensity ?? '', repRangeLabel: oldSlot.reps, sets: oldSlot.sets, isFirstBlock: false, knownWorkingWeights: knownWorkingWeightsFor(profile) }).starting_weight_kg
            if (kg == null || fresh == null) return kg
            const holds = estimateHolds(profile, replacement)
            const capped = capToPlateKg(kg, printedClimbCapKg(fresh, holds, profile), loadingMode(replacement))
            if (capped.bound) capHeld = holds ? 'estimate' : 'backstop'
            return capped.kg
          })()
      const previous = carriedKg == null || week.isCalibrationWeek ? undefined
        : { kg: carriedKg, ...(sameBlock ? { reps: was!.reps } : {}), step: sameBlock && swapStepsLoad(replacement, profile, week, oldSlot.intensity, isMainLiftSlot(oldSlot)), ...(capHeld ? { capHeld } : {}) }
      const replaced = await buildReplacementSlot(oldSlot, replacement, profile, week, isMainLiftSlot(oldSlot), calibrates(mesocycle), previous, hold)
      if (!week.is_deload && !week.isCalibrationWeek && typeof replaced.suggested_load_kg === 'number' && replaced.suggested_load_kg > 0) {
        const prior = previousByLift.get(replacement.name)
        // The lowest across this week's slots, as generation's per-lift record is.
        if (!prior || prior.block !== (week.block_number ?? 1) || prior.kg > replaced.suggested_load_kg || prior.week !== week.week_number)
          previousByLift.set(replacement.name, { kg: replaced.suggested_load_kg, reps: replaced.reps, intensity: replaced.intensity ?? '', block: week.block_number ?? 1, week: week.week_number })
      }
      const exercises = withCompoundPlaced(clearOrphanedSupersetLabels(
        day.exercises.map((e, i) => (i === idx ? replaced : e))
      ), idx, oldSlot.name)
      return { ...day, exercises }
    }))
    // Same tail as the swap, and for the same reason: a ban is a swap that
    // happens everywhere. Dropping a slot outright (the no-candidate branch
    // above) makes the warm-up rebuild matter more, not less.
    let settled: MesocycleWeek = { ...week, days }
    // The hard-day budget may ease only a day the ban may write (B5f): no guard, nothing eased.
    const open = (d: string) => !!isProtected && !isProtected(week.week_number, d)
    for (const dayName of touched) settled = settleWeek(settled, dayName, profile, { mayChange: open, exclusions }).week
    settled = await healthDoseOnWeek(settled, d => touched.includes(d), profile, calibrates(mesocycle), hold, mesocycle)
    // A BANNED STATION (P3b, the lead's review item 2): a format's stations are not exercises, so the search above never
    // finds one. Every untrained day of every week has its formats and jump blocks put inside the ban.
    return settleWeekTypes(settled, profile, exclusions, d => !isProtected?.(week.week_number, d))
  }
}

/** True if the banned name is truly gone from every week — used by the audit and as a sanity check after a ban completes. */
export function containsExerciseName(mesocycle: MesocycleWeek[], name: string): boolean {
  const lower = name.toLowerCase()
  return mesocycle.some(w => w.days.some(d => d.exercises.some(e => e.name.toLowerCase() === lower)))
}
