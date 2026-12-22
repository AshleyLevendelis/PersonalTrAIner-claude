import { Dumbbell, Info, Timer } from 'lucide-react'
import { describeExerciseTempo } from '@/lib/periodization'
import { shownCeilingLabel } from '@/lib/progression-ceiling'
import type { Exercise } from '@/lib/types'
import type { PrescribedLoadSource } from '@/lib/load-prescription'

// ---------------------------------------------------------------------------
// The provenance-styled load chip (LAYOUT-DESIGN.md §1.6.3 / §6.2) — four
// states app-wide, Exercise is the source of truth:
//
//   'assumed_body'  a standards guess we could not build from this person's
//                   body, because they declined a weight/age/sex. Held
//                   deliberately low (load-prescription.ts's
//                   assumedBodyConservatism) and labelled as such.
//   'estimate'      a standards guess from body metrics they DID give.
//   'known_weight'  a real number the trainee reported at onboarding.
//   'logged'        the live progression engine's recommendation from an
//                   actual past session — only ever true on today's session;
//                   browse/peek surfaces never pass this.
//
// Bodyweight (source === undefined) renders no chip and no ⓘ — there is no
// load to explain.
//
// 'assumed_body' was split out of 'estimate' because one word was covering
// two very different claims. A 55kg woman who declined her weight was shown
// a 30-year-old man's squat under the label "suggested" — the same word used
// for a number derived from her own body. The chip is the last place that
// distinction is visible to her, so it has to carry it.
//
// The ⓘ is an explicit, always-visible affordance wherever a chip exists
// (today's ExercisePlan.tsx made the whole chip a silent role="button" only
// when estimate — this renders a real glyph for every state that has copy).
// ---------------------------------------------------------------------------

export type LoadSource = PrescribedLoadSource | 'logged' | 'related_lift' | 'first_time' | 'eased' | 'eased_lift'

const ESTIMATE_CHIP_CLASS = 'border-dashed border-muted-foreground/40 text-muted-foreground/70'
// Fainter still than an estimate, and italic: the visual order on screen has
// to match the confidence order, or the styling is just decoration.
const ASSUMED_CHIP_CLASS = 'border-dashed border-muted-foreground/30 text-muted-foreground/60 italic'
const CONFIDENT_CHIP_CLASS = 'border-foreground/25 bg-foreground/5 text-foreground/90 font-medium'

export function loadChipClass(source: LoadSource | undefined): string {
  if (source === 'assumed_body') return ASSUMED_CHIP_CLASS
  return source === 'estimate' || source === 'first_time' ? ESTIMATE_CHIP_CLASS : CONFIDENT_CHIP_CLASS
}

export function loadSourceLabel(source: LoadSource | undefined, calibration = false): string | null {
  // Not "suggested" — that word implies we suggested it FOR THEM. This number
  // is a floor to start from, and saying so is the whole point of the state.
  if (source === 'assumed_body') return 'starting light'
  // CALIBRATION IS A WEEK, NOT A PROVENANCE, which is why it is a flag here
  // and not a fifth PrescribedLoadSource. The number's origin really is an
  // estimate; what week 1 changes is what the trainee is meant to DO with it.
  //
  // It needed saying because week 1's chip was styled and worded identically
  // to week 7's, so nothing at a glance separated "seed, please overwrite"
  // from "prescription" — and the cue two lines below was left carrying that
  // distinction alone, which is how it ended up reading as an argument with
  // the number above it (7 Sep 2026, Ashley).
  // "start here", not "starting point": the first names the action, the
  // second names the number — and a number named as a point reads as a
  // target (Ashley, 10 Sep 2026, after a session that was too light).
  if (source === 'estimate' && calibration) return 'start here'
  // NEVER LOGGED, OUTSIDE THE TESTING WEEK (todays-card-weights.ts firstExposure): the same words, for the same reason.
  if (source === 'first_time') return 'start here'
  if (source === 'estimate') return 'suggested'
  if (source === 'known_weight') return 'you told us'
  if (source === 'logged') return 'from your last session'
  // NEVER LOGGED, PRICED FROM THE SAME LIFT ON THE OTHER IMPLEMENT (related-lift-price.ts, 30 Nov 2026).
  if (source === 'related_lift') return 'from a related lift'
  // THE FIRST SESSION BACK AFTER A BREAK (layoff.ts): the number is LESS than last
  // session, so "from your last session" over it would be a claim it does not meet.
  if (source === 'eased') return 'eased after your break'
  // ONE LIFT AWAY WHILE TRAINING WENT ON (layoff.ts liftLayoff, 18 Nov 2026): less than last session too, and there
  // was no break, so neither of the two labels above would be true.
  if (source === 'eased_lift') return 'eased: not done lately'
  return null
}

type PerSetLoad = { set_number: number; load_kg: number | null }

/**
 * Do the per-set chips earn their place on this row?
 *
 * TWO RULES OF ASHLEY'S, IN ONE PREDICATE, and it is a function rather than a
 * condition inline in the JSX for a reason worth keeping. Both rules were
 * enforced inline and two gates read them with a regex over this file's
 * source; when the second rule was added on 18 Sep 2026 the regex stopped
 * matching, `test:calibration-search` went red at correct code, and
 * `verify:one-number` went red because the screen it drives has no row the
 * rule lets through. A decision a gate needs to ask about should be something
 * it can CALL.
 *
 *   - NOT IN A CALIBRATION WEEK. Three identical chips are the loudest "this
 *     is fixed" signal on the screen, directly above a cue asking her to
 *     climb. That week's number is a probe for set one and nothing else.
 *   - AND NOT WHEN THEY ALL SAY THE SAME THING — 18 Sep 2026, on her suitcase
 *     carry: *"there's no ramp up sets which is fine but the ui makes it seem
 *     as if there is because the numbers are also at the top where the ramp up
 *     sets usually are."* S1 18kg, S2 18kg, S3 18kg is a row of chips in the
 *     exact position and shape of a build-up ladder, saying nothing the big
 *     number above has not already said. A ladder that does not climb should
 *     not look like one.
 *
 * Declared as a type predicate rather than a plain boolean so the JSX that
 * asks it keeps its narrowing and does not need a second null check that could
 * drift away from this one.
 *
 * Where the loads genuinely differ the chips are the only place that shows it,
 * so they stay — and they do differ in real plans: measured 19 Sep 2026 across
 * a 96-plan spread of the generation grid, 1,352 of 17,293 per-set ladders
 * (7.8%) climb, e.g. Deadlifts at 50 / 52.5 / 57.5.
 */
export function perSetChipsWorthShowing(
  perSet: PerSetLoad[] | null | undefined,
  calibration: boolean,
): perSet is PerSetLoad[] {
  if (calibration) return false
  // The length check is redundant against the Set below (an empty ladder gives
  // a size of 0, which is not > 1) and is kept for the reader, not the result:
  // a mutation removing it on 19 Sep 2026 correctly came back MISSED.
  if (!perSet || perSet.length === 0) return false
  return new Set(perSet.map(s => s.load_kg)).size > 1
}

function explainerFor(source: LoadSource | undefined, loadGuidance?: string, calibration = false): string | null {
  // Week one, before a single set has been logged: the number is deliberately
  // under half the standards estimate, so "find your real weight" is not a
  // caveat on the prescription — it IS the prescription. Same words as the
  // cue on the row (CalibrationCue.tsx), same effort target, and the same
  // instruction to type what you finished on rather than tap through the
  // prescribed default.
  if (calibration && source === 'estimate') {
    return 'Week one starts deliberately light: this is where to begin, not what to lift. '
      + 'After each set, tap how it felt and the app sets the next weight. Stop each set with 3 or 4 reps still in you; '
      + 'week 2 builds from your heaviest set.'
      + (loadGuidance ? ` ${loadGuidance}` : '')
  }
  if (source === 'assumed_body') {
    // MissingBodyMetricsNotice's rule: name the gap, say what still works,
    // give one action, stop. No placeholder figure dressed up as a
    // measurement — the number IS real, it is just deliberately low.
    return "We don't have the body details this would normally be worked out from, so it starts low on purpose rather than guessing. Log what you actually lift and the plan rebuilds from it — or add your weight in Profile." + (loadGuidance ? ` ${loadGuidance}` : '')
  }
  if (source === 'estimate') {
    return "A starting suggestion — we haven't seen you lift yet. Find your real weight and log it; the plan rebuilds from your numbers." + (loadGuidance ? ` ${loadGuidance}` : '')
  }
  if (source === 'known_weight') {
    return 'From what you told us at setup. Log a set and it updates from your real numbers.' + (loadGuidance ? ` ${loadGuidance}` : '')
  }
  if (source === 'logged') {
    return 'Calculated from your last session on this lift.' + (loadGuidance ? ` ${loadGuidance}` : '')
  }
  if (source === 'first_time') {
    return 'You have not logged this lift yet, so this is where to begin. After each set, tap how it felt and the app sets the next weight.' + (loadGuidance ? ` ${loadGuidance}` : '')
  }
  if (source === 'related_lift') {
    return "Not logged yet, so it starts from the same lift on your other kit, on the light side. Log it and it follows your numbers." + (loadGuidance ? ` ${loadGuidance}` : '')
  }
  if (source === 'eased_lift') {
    return 'Eased because you have not done this lift for a few weeks. It climbs back from your next session.' + (loadGuidance ? ` ${loadGuidance}` : '')
  }
  if (source === 'eased') {
    return 'Eased for your first session back after a break. It climbs back from your next session.' + (loadGuidance ? ` ${loadGuidance}` : '')
  }
  return null
}

/**
 * The tempo chip — deliberately rendered in the SAME slot a weight would
 * occupy, because it is the weight's stand-in. For a lift with nothing to
 * load, tempo is the progression lever, and putting it anywhere else would
 * leave that slot reading as empty on the one lift class where the whole
 * defect was "the numbers change and nothing explains why".
 *
 * Styled as CONFIDENT rather than estimate-dashed: unlike a standards-derived
 * weight, this is not a guess about the trainee — it is an instruction, and
 * the visual order on screen has to match the confidence order.
 */
export function TempoChip({ ex }: { ex: Pick<Exercise, 'name' | 'tempo' | 'reps' | 'prescription_type'> }) {
  // Through describeExerciseTempo, not describeTempo: a plan saved before
  // 9 Oct 2026 can still hold a tempo on a hold or a kettlebell swing.
  const described = describeExerciseTempo(ex)
  if (!described) return null
  return (
    <span className={`inline-flex items-center gap-0.5 rounded border px-1 py-0 text-[0.625rem] leading-4 ${CONFIDENT_CHIP_CLASS}`}>
      <Timer className="size-2.5" />{described}
    </span>
  )
}

export function LoadChip({
  ex,
  source,
  explained,
  onToggleExplain,
  progressionNote,
  calibration = false,
  weightAbove = false,
}: {
  ex: Exercise
  source: LoadSource | undefined
  explained: boolean
  onToggleExplain: () => void
  /** Progression engine's per-row note (didProgress/hold copy) — today-session only. */
  progressionNote?: { note: string; didProgress: boolean }
  /** Week 1 with nothing verified yet — changes the words, never the number. */
  calibration?: boolean
  /**
   * The open card already has the weight at its top right (22 Dec 2026: an open lift said its weight twice and where it
   * came from three times, one of them too small to read). So here: one source, in words that can be read, and none at
   * all where the line under it says last time itself. A climbing ladder and the testing week's set 1 keep their chips.
   */
  weightAbove?: boolean
}) {
  // THE EFFORT TARGET IS THE PRESCRIPTION WHEN THERE IS NO WEIGHT, so it must
  // not fall out of the screen along with the chip.
  //
  // Ashley, 17 Sep 2026: she swapped a loaded leg curl for a slider curl
  // mid-session and the replacement card showed her nothing at all — no
  // weight, no effort target — while still offering a plate calculator. The
  // app's answer was CORRECT (a slider curl has no external load), and it
  // rendered as a blank, so a right answer read as a failure and she reported
  // it as one. This early return was half of that: `source == null` is true
  // for every bodyweight movement, and it took `ex.intensity` — the RPE line,
  // the only thing such a movement is prescribed AT — down with the chip it
  // was meant to suppress.
  //
  // The chip itself still goes: there is genuinely no load to explain, and the
  // ⓘ would open an explainer about a number that does not exist.
  if (source == null) {
    if (!ex.intensity) return null
    return (
      <div className="flex flex-col gap-0.5 mt-0.5" data-testid="effort-only">
        <span className="inline-flex items-center gap-0.5 text-[0.625rem] text-muted-foreground">{ex.intensity}</span>
      </div>
    )
  }
  const explainer = explainerFor(source, ex.load_guidance, calibration)
  const label = weightAbove && source === 'logged' && progressionNote ? null : loadSourceLabel(source, calibration)
  // Suppressed once a real logged number is driving the weight: 'logged'
  // means the progression engine is working from what this person actually
  // lifted, so the estimate's ceiling is no longer what is holding it.
  // ...EXCEPT a limit the person told us about, which a logged (or eased) set
  // cannot move: the heaviest dumbbell they own is still the heaviest they own.
  const ceiling = shownCeilingLabel(source, ex)

  const effort = ex.intensity && !(calibration && source === 'estimate') && (
    <span className={`inline-flex items-center gap-0.5 text-muted-foreground ${weightAbove ? 'text-[0.75rem]' : 'text-[0.625rem]'}`}>
      {ex.intensity}
    </span>
  )

  return (
    <div className="flex flex-col gap-0.5 mt-0.5">
      {/* NOT IN THE TESTING WEEK (15 Nov 2026): "RPE 5-6" sat above the start chip saying in gym code what the
          line below now says in plain words. Every other week keeps it. */}
      {!weightAbove && effort}
      <div className={`flex items-center flex-wrap ${weightAbove ? 'gap-x-2 gap-y-1' : 'gap-1'}`}>
        {/* With the weight above, what is left of this row is short: the effort shares it, or the ⓘ stood on a line alone. */}
        {weightAbove && effort}
        {/* NO S1/S2/S3 IN CALIBRATION WEEK. Three identical chips are the
            loudest "this is fixed" signal on the screen, directly above a cue
            asking her to climb. The week's number is a probe for set 1 and
            nothing else, so that is the one chip it gets. */}
        {/* AND NOT WHEN THEY ALL SAY THE SAME THING — Ashley, 18 Sep 2026,
            on her suitcase carry: *"there's no ramp up sets which is fine but
            the ui makes it seem as if there is because the numbers are also at
            the top where the ramp up sets usually are."* S1 18kg, S2 18kg,
            S3 18kg is a row of chips in the exact position and shape of a
            build-up ladder, saying nothing the big number above them has not
            already said. A ladder that does not climb should not look like
            one. Where the loads genuinely differ the chips are the only place
            that shows it, so they stay. Same reasoning as the calibration rule
            above, generalised: the chips earn their place by disagreeing. */}
        {perSetChipsWorthShowing(ex.per_set_load, calibration) ? (
          <>
            <Dumbbell className="size-2.5 text-muted-foreground shrink-0" />
            {ex.per_set_load.map(s => (
              <span
                key={s.set_number}
                className={`inline-flex items-center rounded border px-1 py-0 text-[0.625rem] leading-4 ${loadChipClass(source)}`}
                title={s.display}
              >
                S{s.set_number}: {s.load_kg}kg
              </span>
            ))}
            {/* Read the qualifier OFF the string formatLoad already wrote,
                rather than listing the ones this component happens to know.
                The list-of-three version silently rendered nothing at all when
                'per leg' was added (Ashley, 10 Sep 2026 — a leg curl captioned
                per hand), because a new mode is invisible to a check that
                enumerates the old ones. */}
            {(() => {
              const qualifier = ex.per_set_load[0].display.replace(/^~?[\d.]+kg\s*/, '').replace(/[()]/g, '').trim()
              return qualifier
                ? <span className="text-[0.625rem] text-muted-foreground/70">{qualifier}</span>
                : null
            })()}
          </>
        ) : ex.suggested_load && (!weightAbove || (calibration && (source === 'estimate' || source === 'first_time'))) && (
          <span className={`inline-flex items-center gap-0.5 rounded border px-1 py-0 text-[0.625rem] leading-4 ${loadChipClass(source)}`} data-testid={calibration ? 'probe-chip' : undefined}>
            <Dumbbell className="size-2.5" />{calibration && (source === 'estimate' || source === 'first_time') ? `Set 1 · start at ${ex.suggested_load}` : ex.suggested_load}
          </span>
        )}
        {label && <span className="text-[0.75rem] text-muted-foreground" data-testid="load-source">{label}</span>}
        {/* NOT BEHIND THE ⓘ. The sentence that explains this has existed in
            load_guidance since 30 Aug 2026 — "This is as far as the estimate
            goes… Log a set and the number can start moving again" — and it
            renders only when the info button is tapped. Correct words, one tap
            away from nobody, while the card silently repeated the same
            prescription for the last third of a plan. This is the same fact at
            a glance; the full sentence is still one tap away, unchanged. */}
        {ceiling && (
          <span className="inline-flex items-center rounded border border-dashed border-muted-foreground/40 px-1 py-0 text-[0.5625rem] leading-4 text-muted-foreground/70">
            {ceiling}
          </span>
        )}
        {explainer && (
          <button
            type="button"
            onClick={onToggleExplain}
            aria-label="Why this weight"
            className="hit-slop-44 text-muted-foreground/60 hover:text-muted-foreground"
          >
            <Info className="size-2.5" />
          </button>
        )}
      </div>
      {explained && explainer && (
        <p className="text-[0.625rem] text-muted-foreground/80 italic max-w-xs">{explainer}</p>
      )}
      {progressionNote && (
        <span className={`text-[0.75rem] leading-snug ${progressionNote.didProgress ? 'text-primary-text' : 'text-muted-foreground'}`} data-testid="load-note">
          {progressionNote.note}
        </span>
      )}
    </div>
  )
}
