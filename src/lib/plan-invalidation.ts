// ---------------------------------------------------------------------------
// A PROFILE CHANGE THAT MAKES THE PLAN WRONG — audit §2.1, item 11.
//
// ProfileScreen's savePatch wrote the field and did nothing else. So somebody
// could add a knee injury on the Profile screen and every squat, lunge and
// step-up already in their sixteen-week plan stayed exactly where it was —
// permanently, because nothing re-ran. The app knew about the injury and went
// on prescribing against it. Changing equipment away from a gym was the same:
// the plan kept prescribing barbells they had just said they do not have.
//
// The engine to fix it already existed and was already trusted — the coach
// uses it. What was missing was a route from the Profile screen to it.
//
// ASK, NEVER SILENTLY. A rebuild rewrites somebody's next sixteen weeks,
// possibly mid-block. Doing that as a side effect of a settings toggle would
// be the app changing their training under them. So this module only ever
// DETECTS and DESCRIBES; App.tsx asks, and only a confirm rebuilds.
//
// ONLY FORWARD. Past weeks hold logged sets — real work somebody actually
// did. Rewriting them would make their own history disagree with what they
// remember doing, which is the same rule the coach's injury rebuild follows.
// ---------------------------------------------------------------------------

import { sheetPlan } from './blueprint-edit'
import { BLUEPRINTS_IN_BUILD } from './plan-source'
import { getLocalDateString } from './dev-clock'
import { GP_WORDS, heldLong, startsLower, waitsForGp, type GpFields } from './gp-hold'
import { isStartingOut } from './starting-out'
import { enjoyedTrainingOf } from './enjoyed-training'
import { enjoyedTrainingOfferTitle, enjoyedTrainingOfferDetail } from './coach-voice'
import type { UserProfile, MesocycleWeek, SessionDuration } from './types'
import { rebuildAgainstProfile, type PlanEditContext } from './plan-adaptations'
import { getDurationBudgetSeconds } from './session-duration'
import { isRunningGoal, runningGoalLabel } from './running'
import { withTrainingBase } from './training-base'
import { getFlaggedJoints } from './exercise-plan'
import { hasHealthCondition, isPregnant } from './health-conditions'
import { DUE_DATE_REBUILD_WORDS } from './due-date-words'

/**
 * The fields that make an existing plan wrong, and nothing else.
 *
 * DELIBERATELY SHORT. Age, weight, name, dietary preferences and the rest
 * either feed macros — which already recompute on their own — or do not touch
 * exercise selection at all. Offering a plan rebuild after a name change
 * would teach people to dismiss the dialog without reading it, and then the
 * one that matters gets dismissed too.
 */
// training_style joined on 5 Sep 2026, found while building the chat tool for
// it: generation reads the style in three places (the pool's style filter,
// the base rep range per tier, STYLE_CONFIGS), and Settings saved the field
// without ever offering the rebuild — so the profile said "bodybuilding"
// while the plan on screen stayed the "combat" one until the next full
// regeneration. The same profile-disagrees-with-plan shape training_days had.
// fitness_goal joined on 5 Sep 2026, on Ashley's ruling. It had been kept OFF
// this list deliberately (test:rebuild-offer's own "nothing else does" section
// named it) on the reasoning that the goal feeds macros, which recompute on
// their own. That was half the picture: goal-policies.ts also sets the set
// volume, the rest multipliers and the loaded main-lift rest floor, the
// rep-range shift per tier, which phases are allowed, the split, and the
// conditioning profile — more of the programme than style touches. Put to her
// as a question; she chose to offer the rebuild, same as style.
// start_preference joined 14 Sep 2026, on Ashley's instruction to close the
// setup answers that could never be changed. It is the most plan-shaping of the
// four remaining locked ones: 'move_more' produces the starting-out walking plan
// (starting-out.ts reads exactly this field), 'train' produces a lifting plan.
// Changing it is therefore not a re-price — it is a different plan — so it
// belongs here with goal and style rather than on the ceilings path.
// The three known lifts joined 14 Sep 2026, on Ashley's ruling "rebuild only
// when it matters", chosen over always offering and over never offering.
//
// THEY ARE CONDITIONAL, which nothing else on this list is, and the condition
// is the whole point. `knownWorkingWeights` (exercise-plan.ts) is packed from
// these three ONLY when `skip_calibration_week` is set — otherwise the plan is
// anchored to what was actually lifted in the calibration week and these
// numbers are a record. So correcting one after a calibration week changes no
// weight, and offering to rebuild would be the app asking someone to give up
// their progression for nothing. See detectPlanInvalidation's branch.
export const KNOWN_LIFT_FIELDS = ['known_squat_kg', 'known_bench_kg', 'known_deadlift_kg'] as const
// `session_duration_preference` ADDED 16 Sep 2026. Its absence was not an
// oversight to tidy — it was the whole defect. Changing session length on
// Profile wrote the number and touched nothing else: no rebuild, no re-price.
// The only visible effect was today's card starting to say the session runs
// over (TodayPanel's shortfall line). So "you can set your session length"
// was true about the NUMBER and false about the PLAN.
//
// ASHLEY'S RULING, 16 Sep 2026, from three options: rebuild the rest of the
// block around the new length. Over trimming what is already there (a
// 60-minute session with its end chopped off is not a session designed for
// 45) and over waiting for the next block. Being in this list is what makes
// that happen — everything below reuses the road goal and style already take.
// EXPERIENCE, RECOVERY AND CONDITIONING ADDED 8 Nov 2026, his ruling "Offer a rebuild" (QA round 2): all three are read
// by the plan generator, and changing one on Profile saved it and left the plan as it was, with no word, the session-
// length defect above again. They take the same road goal and style take: an offer, nothing changed until yes.
export const PLAN_INVALIDATING_FIELDS = ['injuries', 'equipment_access', 'training_days', 'training_style', 'fitness_goal', 'start_preference', 'enjoyed_activities', 'health_conditions', 'running_goal', 'running_base_minutes', 'cardio_days_per_week', 'enjoyed_training', 'session_duration_preference', 'training_experience', 'recovery_capacity', 'conditioning_preference', 'due_date', 'health_symptoms', 'current_training', ...KNOWN_LIFT_FIELDS] as const
export type PlanInvalidatingField = typeof PLAN_INVALIDATING_FIELDS[number] | 'concurrent_activities'

/**
 * The offer made when an injury is taken OFF — one object, so the Profile tick
 * and the coach's "recovered" card say the same thing (`injuryRemovalOffer`).
 * "From today" rather than "from this week onwards": it is the literal truth
 * now that a rebuild leaves trained days alone, and the sentence says what the
 * person gets back and what it costs them (the exercises ahead can change).
 */
export const REMOVED_INJURY_OFFER: PlanInvalidation = {
  field: 'injuries',
  title: 'Rebuild your plan now that\'s cleared?',
  detail:
    'Your plan was built to keep clear of that area, so it is still leaving work out. I can ' +
    'rebuild it from today so that work comes back. Some of the exercises ahead will change. ' +
    'Everything you have already logged, and every session you have already done, stays ' +
    'exactly as it is.',
}

export interface PlanInvalidation {
  field: PlanInvalidatingField
  /** What to tell the user, in their terms — never a field name. */
  title: string
  detail: string
  /**
   * The goal as it was, set only on a goal change: "Leave it as it is" puts it back (his ruling 14 Nov 2026, "Undo the
   * goal change"), because the goal is saved before the question and moves calories at once.
   */
  previousGoal?: UserProfile['fitness_goal']
  /** Raised by the chat's Profile-answer card with this id: a rebuild made from it is that card's (its Undo offers it back). */
  fromChatCard?: string
  /**
   * The injuries list before the change, on an injury change: a rebuild keeps his exercises, and the work a cleared
   * injury had ruled out comes back (keep-his-lifts.ts `before`).
   */
  previousInjuries?: string[]
  /**
   * NO QUESTION: the plan rebuilds at once (his ruling 11 Dec 2026, "Rebuild automatically", for a due date: her weeks
   * are a safety rule, not a preference). The value the change saved rides with it, so the rebuild never reads a profile
   * that has not caught up.
   */
  automatic?: { due_date: string | null }
  /**
   * A SYMPTOM WAS TICKED (gp-hold.ts, 27 Dec 2026): the plan becomes walks at once, no question. What was saved rides with it.
   */
  gpHold?: GpFields
  /**
   * WHAT HER PREGNANCY SETTINGS WERE BEFORE THE CHANGE (K3): a rebuild after the Pregnant tick comes off, or a due date
   * moves later, lets the work her old weeks ruled out come back (keep-his-lifts.ts `before`), as a cleared injury does.
   */
  previous?: Pick<UserProfile, 'health_conditions' | 'due_date'>
  /**
   * THE POSTNATAL RESTART (the lead's ruling P, 11 Dec 2026): resuming after her due date offers a fresh plan from week 1
   * with a testing week, built without the pregnancy settings, never the pregnancy-era plan back. Apply starts it again
   * (App handleRestartPlan) instead of rebuilding from this week.
   */
  restart?: boolean
}

/**
 * Does this patch invalidate the plan, and if so, what should we say?
 *
 * Compares against the profile as it was, so re-saving the same injuries
 * (which the picker does on every toggle) does not raise an offer when
 * nothing actually changed.
 */
export function detectPlanInvalidation(
  before: UserProfile,
  patch: Partial<UserProfile>,
): PlanInvalidation | null {
  // HER DUE DATE, while Pregnant is ticked: the plan follows her weeks at once (his ruling 11 Dec 2026).
  if ('due_date' in patch && (patch.due_date ?? null) !== (before.due_date ?? null) && isPregnant({ ...before, ...patch })) {
    return { field: 'due_date', title: DUE_DATE_REBUILD_WORDS.done, detail: '', automatic: { due_date: patch.due_date ?? null }, previous: { health_conditions: before.health_conditions ?? [], due_date: before.due_date ?? null } }
  }
  // THE HEALTH SCREEN (gp-hold.ts). Ticking holds the plan at once; clearing offers the plan his other answers earn.
  if ('health_symptoms' in patch || 'gp_cleared_on' in patch) {
    const held = waitsForGp({ ...before, ...patch }), was = waitsForGp(before)
    if (held) return { field: 'health_symptoms', title: '', detail: '', gpHold: { health_symptoms: patch.health_symptoms ?? before.health_symptoms, health_symptoms_on: patch.health_symptoms_on ?? before.health_symptoms_on ?? null, health_symptoms_at: patch.health_symptoms_at ?? before.health_symptoms_at ?? null, gp_cleared_on: null, gp_walks_since: patch.gp_walks_since ?? before.gp_walks_since ?? null } }
    if (was) return gpClearedOffer({ ...before, ...patch }, heldLong(before, patch.gp_cleared_on ?? patch.health_symptoms_on ?? '', before.created_at ? getLocalDateString(new Date(before.created_at)) : null))
  }
  if ('current_training' in patch && startsLower(before) !== startsLower(patch)) {
    const lower = startsLower(patch)
    return {
      field: 'current_training',
      title: 'Rebuild your first block for this?',
      detail: (lower ? 'I can rebuild your first block with fewer sets and easy cardio, building up from the next block. '
        : 'I can rebuild your first block at its full number of sets. ') + 'Everything you have already logged stays exactly as it is.',
    }
  }
  if ('injuries' in patch) {
    const was = [...(before.injuries ?? [])].sort()
    const now = [...(patch.injuries ?? [])].sort()
    if (was.join('|') !== now.join('|')) {
      const added = now.filter(i => !was.includes(i))
      // ONLY FOR AN AREA THE PLAN CAN WORK AROUND (the Profile walk, 19 Nov 2026). "Other (describe)" keeps what he
      // typed on the list and says, truthfully, that it changes no exercise; this then offered "Rebuild your plan
      // around this? ... it still includes exercises that work the area you just flagged", which was not true of
      // words the plan cannot read. The same test the removal below has always used.
      if (added.some(code => getFlaggedJoints([code]).size > 0)) {
        return {
          field: 'injuries',
          previousInjuries: was,
          title: 'Rebuild your plan around this?',
          detail:
            'Your current plan was built before you added that, so it still includes exercises ' +
            'that work the area you just flagged. I can rebuild it from this week onwards to ' +
            'work around it. Everything you have already logged stays exactly as it is.',
        }
      }
      // A REMOVAL OFFERS TOO — test log H5, 9 Oct 2026, the plan's owner
      // question 1 built as its recommended answer (B) and recorded as decided
      // unprompted and reversible.
      //
      // Until then this branch returned nothing, on the reasoning that a plan
      // built around an injury is "merely more cautious than it needs to be".
      // Measured on the tester's own profile: without the shoulder flag Monday
      // has three chest exercises and ten working sets instead of two and
      // seven, and Saturday is a real shoulder day instead of a third leg day.
      // "More cautious" was one press a week for sixteen weeks, with a note on
      // screen sending the person to Profile, where un-ticking did nothing.
      //
      // Declining costs nothing and changes nothing. Nothing already trained
      // is touched: rebuildAgainstProfile keeps every trained day as it was.
      //
      // ONLY FOR AN AREA THE PLAN ACTUALLY WORKED AROUND. Profile still holds
      // free-text entries from before the picker ("tennis elbow"); they never
      // changed a plan, so clearing one has nothing to give back.
      const removed = was.filter(i => !now.includes(i))
      if (removed.some(code => getFlaggedJoints([code]).size > 0)) return { ...REMOVED_INJURY_OFFER, previousInjuries: was }
    }
  }

  // The plan is built from the days marked available (exercise-plan.ts:4066),
  // so dropping a day leaves sessions scheduled on a day they have just said
  // they do not train. Same shape as the equipment case — added after the
  // audit's own probe caught it missing from the first pass.
  // The week is BUILT AROUND a second sport (concurrent-activity.ts steers the
  // lighter sessions onto its days). Removing it from the Profile leaves a
  // plan arranged around evenings that no longer have a class — not unsafe,
  // but not the plan they would get now, so offer the rebuild the same way a
  // dropped training day does.
  if ('concurrent_activities' in patch) {
    const key = (list: UserProfile['concurrent_activities']) =>
      (list ?? []).map(a => `${a.name.toLowerCase()}:${[...(a.days ?? [])].sort().join(',')}`).sort().join('|')
    if (key(before.concurrent_activities) !== key(patch.concurrent_activities)) {
      return {
        field: 'concurrent_activities',
        title: 'Rebuild your plan around this?',
        detail:
          'Your current plan was arranged around your other training — the lighter gym days ' +
          'sit on those class days. Now that has changed, I can rebuild from this week onwards ' +
          'to match. Everything you have already logged stays exactly as it is.',
      }
    }
  }

  if ('training_days' in patch) {
    const dayKey = (days: UserProfile['training_days'] | undefined) =>
      (days ?? []).filter(d => d.available).map(d => d.day).sort().join('|')
    // No plan can be built around zero days, so a week with none is never offered a rebuild (QA round 2, 8 Nov 2026:
    // it was, and the rebuild crashed on Home). The Profile editor keeps the last day ticked; this is the backstop.
    if (dayKey(patch.training_days) !== '' && dayKey(before.training_days) !== dayKey(patch.training_days)) {
      return {
        field: 'training_days',
        title: 'Rebuild your plan around these days?',
        detail:
          'Your current plan was built around the days you had before, so it still puts sessions ' +
          'on days you have just changed. I can rebuild it from this week onwards to fit the new ' +
          'week. Everything you have already logged stays exactly as it is.',
      }
    }
  }

  if ('equipment_access' in patch && patch.equipment_access !== before.equipment_access) {
    // WHICH WAY THE KIT MOVED (QA round 2, 8 Nov 2026): the one sentence said "it still asks for equipment you have
    // just told me you do not have" to someone who had just said they have MORE. Ordered from most kit to least.
    const RANK: Record<string, number> = { full_gym: 3, home_gym: 2, minimalist: 1, bodyweight: 0 }
    const gained = (RANK[patch.equipment_access ?? ''] ?? 0) > (RANK[before.equipment_access ?? ''] ?? 0)
    return {
      field: 'equipment_access',
      title: 'Rebuild your plan for this equipment?',
      detail: gained
        ? 'You have more kit than your plan was built for. I can rebuild it from this week onwards: your exercises ' +
          'stay, and any that stood in for kit you did not have go back to the one they replaced. ' +
          'Everything you have already logged stays exactly as it is.'
        : 'Your current plan was built for what you had before, so it still asks for equipment ' +
          'you have just told me you do not have. I can rebuild it from this week onwards. ' +
          'Everything you have already logged stays exactly as it is.',
    }
  }

  if ('training_style' in patch && patch.training_style !== before.training_style) {
    return {
      field: 'training_style',
      title: 'Rebuild your plan in this style?',
      detail:
        'Your current plan was built for the style you had before, so the exercises and rep ' +
        'ranges still follow it. I can rebuild it from this week onwards in the new style. ' +
        'Everything you have already logged stays exactly as it is.',
    }
  }

  // EXPERIENCE, RECOVERY, CONDITIONING (his ruling 8 Nov 2026, "Offer a rebuild"): each shapes what the plan holds, so
  // a change to one is offered the same rebuild, in words about what it shapes.
  const SHAPING: { field: 'training_experience' | 'recovery_capacity' | 'conditioning_preference'; title: string; shapes: string }[] = [
    { field: 'training_experience', title: 'Rebuild your plan for this experience level?', shapes: 'the exercises, how many sets and the starting weights still follow' },
    { field: 'recovery_capacity', title: 'Rebuild your plan around this recovery?', shapes: 'how much work each week holds still follows' },
    { field: 'conditioning_preference', title: 'Rebuild your plan with this conditioning?', shapes: 'how much cardio each week holds still follows' },
  ]
  for (const f of SHAPING) {
    if (f.field in patch && patch[f.field] != null && patch[f.field] !== before[f.field]) {
      return {
        field: f.field,
        title: f.title,
        detail:
          `Your current plan was built for your earlier answer, so ${f.shapes} it. I can rebuild it from ` +
          'this week onwards. Everything you have already logged stays exactly as it is.',
      }
    }
  }

  // THE THREE KNOWN LIFTS — and the condition is her ruling, not an
  // optimisation. See KNOWN_LIFT_FIELDS above for why a calibrated plan must
  // NOT be offered a rebuild over these.
  const movedLifts = KNOWN_LIFT_FIELDS.filter(f => f in patch && patch[f] != null && patch[f] !== before[f])
  if (movedLifts.length > 0 && before.skip_calibration_week) {
    const LIFT_WORDS: Record<string, string> = {
      known_squat_kg: 'squat', known_bench_kg: 'bench press', known_deadlift_kg: 'deadlift',
    }
    const named = movedLifts.map(f => LIFT_WORDS[f]).join(' and ')
    return {
      field: movedLifts[0] as PlanInvalidatingField,
      title: `Rebuild around your ${named}?`,
      detail: `You skipped the first week's testing, so your weights were worked out from the numbers `
        + `you gave at setup — including that one. I can rebuild your plan from this week onwards `
        + `around the corrected figure. Everything you have already logged stays exactly as it is.`,
    }
  }

  if ('start_preference' in patch && patch.start_preference !== before.start_preference) {
    const toTraining = patch.start_preference === 'train'
    return {
      field: 'start_preference',
      title: toTraining ? 'Build you a training plan?' : 'Go back to easing in?',
      detail: toTraining
        ? 'Your current plan is the easing-in one — walks and easy movement, built for starting '
          + 'from scratch. I can build you a proper training plan from this week onwards. '
          + 'Everything you have already logged stays exactly as it is.'
        : 'Your current plan is a training plan. I can rebuild it from this week onwards as the '
          + 'easing-in one — walks and easy movement, building a little at a time. Everything '
          + 'you have already logged stays exactly as it is.',
    }
  }

  // WHAT A DOCTOR HAS SAID TO WATCH (his ruling 14 Nov 2026; health-conditions.ts): sets short of all-out and cardio by
  // effort. Offered like every other rebuild: nothing changes until yes.
  if ('health_conditions' in patch
      && [...(patch.health_conditions ?? [])].sort().join(',') !== [...(before.health_conditions ?? [])].sort().join(',')) {
    const now = (patch.health_conditions ?? []).length > 0
    // PREGNANT (his "Exercise rules only"): the rebuild also leaves out jumping and lying-flat moves, and says so.
    const pregnantNow = (patch.health_conditions ?? []).includes('pregnancy')
    const pregnantBefore = (before.health_conditions ?? []).includes('pregnancy')
    const moves = pregnantNow ? ' It also leaves out jumping moves and moves lying flat on your back or front, each swapped for one that works the same muscles.'
      : pregnantBefore ? ' It also brings back the jumping and lying-flat moves the plan left out.' : ''
    return {
      field: 'health_conditions',
      previous: { health_conditions: before.health_conditions ?? [], due_date: before.due_date ?? null },
      title: now ? 'Rebuild your plan around this?' : 'Rebuild your plan without the limits?',
      detail: (now
        ? 'I can rebuild your plan from this week so every set stops short of all-out and your cardio is set by effort, not heart rate.'
        : 'I can rebuild your plan from this week without those limits on effort.')
        + moves + ' Everything you have already logged stays exactly as it is.',
    }
  }

  // WHAT HE ENJOYS BESIDES WALKING (his 13 Nov 2026 strategy, slice 3): one walk a week becomes a swim or a ride.
  if ('enjoyed_activities' in patch
      && [...(patch.enjoyed_activities ?? [])].sort().join(',') !== [...(before.enjoyed_activities ?? [])].sort().join(',')) {
    const now = (patch.enjoyed_activities ?? []).map(a => (a === 'swimming' ? 'a swim' : a === 'cycling' ? 'a ride' : a))
    return {
      field: 'enjoyed_activities',
      title: now.length > 0 ? `Swap a walk a week for ${now.join(' or ')}?` : 'Back to walks only?',
      detail: now.length > 0
        ? `I can rebuild your plan from this week so one walk a week is ${now.join(' or ')}, at the same easy effort and the same minutes. Everything you have already logged stays exactly as it is.`
        : 'I can rebuild your plan from this week with every activity day as a walk. Everything you have already logged stays exactly as it is.',
    }
  }

  // THE TRAINING HE ENJOYS (workout-types.ts, his 15 Dec 2026 ruling): his formats, a class-style day and jump blocks
  // join the plan or leave it. Offered like every other rebuild: nothing changes until yes. The words are coach-voice's.
  if ('enjoyed_training' in patch
      && [...enjoyedTrainingOf(patch)].sort().join(',') !== [...enjoyedTrainingOf(before)].sort().join(',')) {
    const picks = enjoyedTrainingOf(patch)
    return {
      field: 'enjoyed_training',
      title: enjoyedTrainingOfferTitle(picks),
      detail: enjoyedTrainingOfferDetail(picks),
    }
  }

  // A RUNNING GOAL (his 13 Nov 2026 strategy, slice 6; running.ts): runs join the week and replace lifting days down to
  // two (one for a half), or leave it again. Offered like every other rebuild: nothing changes until yes.
  if ('running_goal' in patch && (patch.running_goal ?? null) !== (before.running_goal ?? null)) {
    const goal = isRunningGoal(patch.running_goal) ? patch.running_goal : null
    return {
      field: 'running_goal',
      title: goal ? `Build running into your plan: ${runningGoalLabel(goal).toLowerCase()}?` : 'Take running out of your plan?',
      detail: goal
        ? 'I can rebuild your plan from this week with runs on some of your training days, building up week by week in minutes and effort, and lifting on the rest (at least two days, one for a half marathon). Everything you have already logged stays exactly as it is.'
        : 'I can rebuild your plan from this week with every training day back to lifting. Everything you have already logged stays exactly as it is.',
    }
  }

  // CARDIO DAYS A WEEK (cardio-days.ts, his 24 Nov 2026 "A"): sessions of their own on some training days, lifting
  // keeping two. Offered like every other rebuild: nothing changes until yes.
  if ('cardio_days_per_week' in patch && (patch.cardio_days_per_week ?? 0) !== (before.cardio_days_per_week ?? 0)) {
    const n = Number(patch.cardio_days_per_week ?? 0)
    return {
      field: 'cardio_days_per_week',
      title: n > 0 ? `Build ${n} cardio day${n === 1 ? '' : 's'} into your plan?` : 'Take the cardio days out of your plan?',
      detail: n > 0
        ? 'I can rebuild your plan from this week with cardio sessions on some of your training days (intervals on the round timer, steady sessions on a countdown) and lifting on the rest, at least two days. Everything you have already logged stays exactly as it is.'
        : 'I can rebuild your plan from this week with those days back to lifting. Everything you have already logged stays exactly as it is.',
    }
  }

  // AFTER the others deliberately. This function returns the FIRST match, and
  // a patch that changes goal AND length is really about the goal — that
  // rebuild covers the length anyway, and offering the smaller reason would
  // describe the change wrongly.
  if ('session_duration_preference' in patch
      && patch.session_duration_preference !== before.session_duration_preference) {
    // ASKED OF THE ENGINE, NOT OF THE STRING. Comparing '30-45' < '45-60'
    // lexicographically gives the right answer for all four current values
    // by pure coincidence of their first digits — and a future '100-120'
    // would sort BELOW '30-45' and silently invert the sentence. The budget
    // function is the app's own source of truth for how long each tier is,
    // so it is the thing to ask.
    const shorter = getDurationBudgetSeconds(patch.session_duration_preference as SessionDuration)
      < getDurationBudgetSeconds(before.session_duration_preference as SessionDuration)
    return {
      field: 'session_duration_preference',
      title: 'Rebuild your sessions around the time you have?',
      detail:
        'Your current plan was built around your old session length, so the number of exercises, '
        + 'how many sets and how long you rest all still follow it. I can rebuild it from this week '
        + 'onwards to fit the time you actually have'
        + (shorter
          ? ' — sessions designed to be shorter, rather than the same ones with the end cut off.'
          : ' — with the extra time used properly, rather than left over.')
        + ' Everything you have already logged stays exactly as it is.',
    }
  }

  // LAST, and the order matters for the same reason session length sits above
  // it: this function returns the FIRST match, and the goal is the answer the
  // others qualify. A patch that changes the goal alone reaches here; a patch
  // that changes the goal AND something smaller is described by the smaller
  // one only if that one is genuinely a different request. Nothing today
  // produces such a patch — each row on Profile saves one field — so this
  // ordering is a statement of intent rather than a live branch.
  if ('fitness_goal' in patch && patch.fitness_goal !== before.fitness_goal) {
    return {
      field: 'fitness_goal',
      previousGoal: before.fitness_goal,
      title: 'Rebuild your plan for this goal?',
      // BOTH HALVES, BEFORE THE TAP — Ashley's ruling, 17 Sep 2026, from three
      // options: training and food, from this week. The goal is the only
      // invalidating field that is also an input to the calorie and macro
      // calculation, so it is the only one whose offer has a food sentence.
      // Saying "your plan" and quietly rebuilding the meals too would be the
      // silent change the whole propose-then-confirm rail exists to prevent.
      detail:
        'Your current plan was built for the goal you had before, so how much you do, how long ' +
        'you rest, the rep ranges and the conditioning all still follow it. I can rebuild it ' +
        'from this week onwards for the new goal, and rebuild your meals around the new ' +
        'calorie and macro targets at the same time — that part takes a moment. Everything you ' +
        'have already logged stays exactly as it is.',
    }
  }

  return null
}

/**
 * THE OFFER ONCE HIS GP IS HAPPY, or the tick comes off. In the words of "easing in to training" (start_preference), and
 * nothing is rebuilt until he says yes. His other answers may still earn the easing-in plan, and then it says so.
 *
 * `long` (held since setup, or three weeks or more; heldLong): START AGAIN FROM WEEK 1, by the road the postnatal restart takes
 * (CSCS, the lead, 27 Dec 2026). In place it began part-way up the plan: week 9's first session was triples at Maximal Strength
 * for somebody who had only walked. A shorter wait goes on from this week, eased by the ordinary return-after-a-break rules.
 */
export function gpClearedOffer(after: UserProfile, long: boolean): PlanInvalidation {
  const walks = isStartingOut(after)
  return {
    field: 'health_symptoms',
    title: walks ? 'Build your easing-in plan?' : 'Build you a training plan?',
    ...(long ? { restart: true } : {}),
    detail: long && !walks ? GP_WORDS.restartDetail : (walks ? 'Your current plan is easy walks only. I can rebuild it from this week onwards as the easing-in one your other answers fit: walks, with short home sessions joining in later. '
      : 'Your current plan is easy walks. I can build you the training plan your other answers fit, from this week onwards. ')
      + 'Everything you have already logged stays exactly as it is.',
  }
}

export interface RebuildResult {
  ok: boolean
  mesocycle?: MesocycleWeek[]
  /** Set when the rebuild could not run — shown, never swallowed. */
  error?: string
  /** How many weeks were regenerated, for telling the user what happened. */
  weeksRebuilt?: number
  /** The weeks whose sessions actually CHANGED, oldest first: what a receipt may claim (Sam, 20 Oct 2026). */
  weeksChanged?: number[]
}

/**
 * THE RECEIPT'S LINE FOR A REBUILD, from what actually changed. Sam's receipt read "Rebuilt 16 weeks from week 1
 * on" while trained days, protected days and days before the start she asked for were all left as they were: the
 * count was every week from the start, changed or not. Now it names the weeks whose sessions differ and the first of
 * them, and says so plainly when nothing needed to change.
 */
export function rebuiltLine(result: Pick<RebuildResult, 'weeksChanged' | 'weeksRebuilt'>, fromWeek: number): string {
  const changed = result.weeksChanged
  if (!changed) return `Rebuilt ${result.weeksRebuilt} week${result.weeksRebuilt === 1 ? '' : 's'} from week ${fromWeek} on`
  if (changed.length === 0) return 'No session on your plan needed to change'
  return `Changed ${changed.length} week${changed.length === 1 ? '' : 's'}, from week ${changed[0]} on`
}

/**
 * Regenerate the plan from `currentWeek` forward against the UPDATED profile.
 *
 * The profile passed in is already the new one — App merges the patch before
 * calling — so there is no clone-building here and no second source of truth
 * about what the user's injuries are.
 */
/**
 * WHICH REBUILDS KEEP HIS EXERCISES (the lead's CSCS ruling, 11 Dec 2026). A change about WHICH exercises suit him (his
 * goal, his style, his experience, starting with walks or with training) may re-pick them, and the card says so; every
 * other change keeps them (days move sessions, an injury or kit replaces only what it rules out, length and volume change
 * the shape). Basis (CSCS): exercise selection follows the goal, the style and the level; days, kit, injuries and time
 * are logistics, and a coach changes logistics without changing the programme he is progressing on.
 */
export function rebuildKeepsLifts(field: PlanInvalidatingField | null | undefined): boolean {
  return field !== 'fitness_goal' && field !== 'training_style' && field !== 'training_experience' && field !== 'start_preference' && field !== 'health_symptoms'
}

/**
 * WHICH REBUILDS CARRY HIS EARNED WEIGHTS (the lead's ruling K1, 11 Dec 2026): only a change that is not about load (the
 * plan update passes its own). Every other cause (kit, a ceiling, the due date, a health condition, a corrected known
 * lift, volume, recovery) takes the fresh weights, and even these carry only where no load rule reaches the lift that
 * week (keep-his-lifts.ts loadRuleApplies).
 */
export function rebuildLoadCarries(field: PlanInvalidatingField | null | undefined): boolean {
  return LOAD_NEUTRAL_CAUSES.has(field as PlanInvalidatingField)
}
/**
 * Widened the same day (the lead, CSCS, "to keep his 11 Oct ruling as wide as is safe"): an earned weight is the best
 * evidence a coach has, so a change of goal, style or experience carries it too, converted across the new rep range;
 * and an injury carries it for every lift that does not load that joint (loadRuleApplies holds the joint's back). It
 * never carries on a cause ABOUT load: a ceiling, the due date or pregnancy, a health condition, a corrected known lift.
 */
const LOAD_NEUTRAL_CAUSES: ReadonlySet<PlanInvalidatingField> = new Set<PlanInvalidatingField>(['training_days', 'session_duration_preference', 'fitness_goal', 'training_style', 'training_experience', 'injuries'])

/**
 * MAY THE SAME LIFT COME BACK HEAVIER (no-rise-on-rebuild.ts; 26 Dec 2026)? Only when the change says how strong he is: his level,
 * or a lift he gave at setup.
 */
function rebuildMayRaise(field: PlanInvalidatingField | null | undefined): boolean {
  return field === 'training_experience' || (KNOWN_LIFT_FIELDS as readonly string[]).includes(String(field))
}

/** The keep options for a rebuild raised by this change (the card's trial and the tap pass the same ones). */
export function rebuildKeepFor(profile: UserProfile, cause: PlanInvalidation | null | undefined): { keep: boolean; loadCarries: boolean; mayRaise: boolean; before?: UserProfile } {
  return {
    keep: rebuildKeepsLifts(cause?.field),
    mayRaise: rebuildMayRaise(cause?.field),
    loadCarries: rebuildLoadCarries(cause?.field),
    ...(cause?.previousInjuries || cause?.previous ? { before: { ...profile, ...(cause.previousInjuries ? { injuries: cause.previousInjuries } : {}), ...(cause.previous ?? {}) } } : {}),
  }
}

export async function rebuildFromCurrentWeek(
  given: UserProfile,
  exclusions: string[],
  mesocycle: MesocycleWeek[],
  currentWeek: number,
  /**
   * Which days are already trained, and what is temporarily being eased off.
   * Required: "from this week onwards" used to mean the whole live week,
   * including the days of it already done. See rebuildAgainstProfile.
   */
  context: PlanEditContext,
  /**
   * `fromDate`: the first date she asked the change to start (run 5, H28: "from next week" rebuilt this week).
   * `seedKey`: the same plan on the card and on confirm — the card is read off a trial run of this very function.
   */
  opts: {
    fromDate?: string; seedKey?: string; pickFreshWeek?: Parameters<typeof rebuildAgainstProfile>[6]
    /**
     * HIS EXERCISES STAY (keep-his-lifts.ts; the lead's CSCS ruling, 11 Dec 2026): the default. A change of days,
     * injuries, kit, session length or volume changes the plan's shape and keeps his lifts in it. `false` for a change
     * that is about WHICH exercises (goal, style, experience, the starting point: rebuildKeepsLifts) and for the plan
     * update, which keeps them itself.
     */
    keep?: boolean
    /** The profile before the change, when it can give work back (an injury cleared): that work comes in. */
    before?: UserProfile
    /** His earned weights may come with his lifts (rebuildLoadCarries). Absent: the fresh weights, the safe side. */
    loadCarries?: boolean
    /** The change says how strong he is (rebuildMayRaise), so the same lift may come back heavier. Absent: never. */
    mayRaise?: boolean
  } = {},
): Promise<RebuildResult> {
  const profile = withTrainingBase(given, context.trainingBaseWeeks)
  const forward = mesocycle.filter(w => w.week_number >= currentWeek).map(w => w.week_number)
  if (forward.length === 0) {
    // The block is over. Nothing ahead to rebuild is a legitimate outcome,
    // not a failure — and saying "rebuilt 0 weeks" would be a lie about
    // having done something.
    return { ok: false, error: 'There are no weeks left in this plan to rebuild.' }
  }

  try {
    const fresh = await rebuildAgainstProfile(profile, exclusions, mesocycle, forward, { ...context, ...(opts.fromDate ? { fromDate: opts.fromDate } : {}), loadCarries: opts.loadCarries === true }, opts.seedKey, opts.pickFreshWeek)
    let rebuilt = fresh
    // A PLAN FROM THE SESSION SHEET, MADE AGAIN FROM IT (blueprint-edit.ts): the same person gets the same names, so his lifts are still there; his swaps, his
    // additions and his earned weights were put back day by day above. Nothing else is moved, filled or balanced: the day is the sheet's.
    const sheet = BLUEPRINTS_IN_BUILD && sheetPlan(fresh.slice(-1))
    if (BLUEPRINTS_IN_BUILD && sheet) {
      const { carryRampPrices, profileForWeeks } = await import('./keep-his-lifts')
      const regenerated = (n: number, day: string) => { const at = (ws: MesocycleWeek[]) => ws.find(w => w.week_number === n)?.days.find(d => d.day === day); return !!at(fresh) && at(fresh) !== at(mesocycle) }
      rebuilt = carryRampPrices(mesocycle, fresh, { liveWeek: currentWeek, regenerated, profileFor: profileForWeeks(profile, context, fresh, context.calendar.planCreatedAt, context.calendar.today), loadCarries: opts.loadCarries === true })
      if (!opts.mayRaise) {
        const { noRiseOnRebuild } = await import('./no-rise-on-rebuild')
        rebuilt = noRiseOnRebuild(mesocycle, rebuilt, { liveWeek: currentWeek, acrossReps: true })
      }
    } else if (opts.keep !== false) {
      const { keepAfterRebuild, profileForWeeks } = await import('./keep-his-lifts')
      const profileFor = profileForWeeks(profile, context, fresh, context.calendar.planCreatedAt, context.calendar.today)
      rebuilt = await keepAfterRebuild(mesocycle, fresh, { liveWeek: currentWeek, exclusions, profileFor, before: opts.before, planCreatedAt: context.calendar.planCreatedAt, loadCarries: opts.loadCarries === true, mayRaise: opts.mayRaise })
    } else if (!opts.mayRaise) {
      const { noRiseOnRebuild } = await import('./no-rise-on-rebuild')
      rebuilt = noRiseOnRebuild(mesocycle, fresh, { liveWeek: currentWeek, acrossReps: true })
    }
    if (hasHealthCondition(profile)) {
      const { priceLoggedWithHealthTick } = await import('./health-logged-price')
      const { profileForWeeks } = await import('./keep-his-lifts')
      const ahead = new Set(forward)
      rebuilt = priceLoggedWithHealthTick(mesocycle, rebuilt, profileForWeeks(profile, context, fresh, context.calendar.planCreatedAt, context.calendar.today), (n, day) => ahead.has(n) && !context.isProtected?.(n, day))
    }
    // HIS FORMATS AND JUMP BLOCKS INSIDE HIS HARD STOPS (P3b, the lead's review item 2): a kept day or lift can carry one the
    // fresh weeks would not hold. Every rebuilt week, with any temporary ease-off laid over the profile, trained days left.
    {
      const { settlePlanTypes } = await import('./settle-week')
      const { constraintProfile } = await import('./effective-constraints')
      const forwardSet = new Set(forward)
      rebuilt = settlePlanTypes(rebuilt, constraintProfile(profile, context.constraints), exclusions, context.isProtected, n => forwardSet.has(n))
    }
    if (!sheet) {
      const { settleRebuiltVolume } = await import('./exercise-plan')
      const { constraintProfile } = await import('./effective-constraints')
      rebuilt = settleRebuiltVolume(rebuilt, constraintProfile(profile, context.constraints), exclusions, { fromWeek: currentWeek, fresh, planCreatedAt: context.calendar.planCreatedAt,
        mayWrite: (n, day) => !context.isProtected?.(n, day) && JSON.stringify(rebuilt.find(w => w.week_number === n)?.days.find(d => d.day === day)?.exercises) !== JSON.stringify(mesocycle.find(w => w.week_number === n)?.days.find(d => d.day === day)?.exercises) })
    }
    // FROM 28 WEEKS PREGNANT THE HOLD IS THE LAST WORD (28 Dec 2026): it ended the keep pass, and the week's volume is settled after that,
    // so an injury ticked at week 6 printed a pulldown a plate heavier at a block edge past 28 weeks.
    if (isPregnant(profile)) {
      const { holdLatePregnancyWeeks, latePregnancyHold } = await import('./late-pregnancy-hold')
      const forwardSet = new Set(forward)
      rebuilt = holdLatePregnancyWeeks(rebuilt, profile, latePregnancyHold(profile, rebuilt, context.calendar.planCreatedAt), (n, day) => !forwardSet.has(n) || !!context.isProtected?.(n, day))
    }
    const daysOf = (weeks: MesocycleWeek[], n: number) => JSON.stringify(weeks.find(w => w.week_number === n)?.days ?? null)
    const weeksChanged = forward.filter(n => daysOf(mesocycle, n) !== daysOf(rebuilt, n)).sort((a, b) => a - b)
    return { ok: true, mesocycle: rebuilt, weeksRebuilt: forward.length, weeksChanged }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
