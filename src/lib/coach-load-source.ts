// ---------------------------------------------------------------------------
// WHERE A WEIGHT CAME FROM, for the coach (30 Nov 2026, Ashley's real chat).
//
// He said "The bench press weights seem too light for me". The plan had about 52.5 kg for 3 x 6-8 at 120 s rest, and
// the coach replied "because this block uses higher reps and shorter rest to build your base and prime your
// connective tissue before heavier loads kick in". Every part of that was invented: 6-8 reps at two minutes is
// neither higher reps nor short rest. The real reason was that he had no barbell bench in his history, so the app
// priced it from a general estimate. The app KNEW that (the row's load_source, the card's "suggested" chip) and never
// told the coach, so the coach filled the gap with a periodisation story.
//
// So every loaded lift of the week reaches the coach with its dose (sets, reps, rest) and the app's own source for its
// weight, in the same words the card means. The server reads the same list to refuse a reply that gives a rep or rest
// reason the lift's real numbers contradict (_shared/dose-claim.ts).
//
// The order of the ladder is the card's (TodayPanel's loadSourceFor): a break's easing first, then this ONE lift eased,
// then his own log, then the plan's stored source.
// ---------------------------------------------------------------------------
import type { Exercise, WorkoutDay } from './types'
import { EXERCISE_DATABASE, getExerciseEntry, getExerciseId } from './exercise-db'
import { carriedWeightFor, type CarrySet } from './set-row'
import type { CardWeight } from '../../supabase/functions/_shared/today-card-weight'
import { easyAskQuestion, pickedEasyStep, type EasyAsk } from './easy-ask'

export type CoachLoadSourceKey =
  | 'eased_break' | 'eased_lift' | 'set_by_you' | 'history' | 'related_lift'
  | 'told' | 'starting_light' | 'testing_week' | 'estimate' | 'bodyweight' | 'ramp_estimate' | 'log_forecast'

/** What the card knows about today's row that the stored plan does not. */
export interface LiveLoadFacts {
  /** A break eases every weight today (layoff.ts easesWeights). */
  breakEases?: boolean
  /** Lifts today's card prices from his own log, by name (todaysCardWeights' loads). */
  fromLog?: ReadonlySet<string>
  /** Lifts eased today after weeks away from that lift alone (the card's staleEased). */
  staleEased?: ReadonlySet<string>
  /** Lifts today's card priced from a related logged lift, by name, with that lift's name (Builder A2's note `related`). */
  related?: ReadonlyMap<string, string>
  /** Today's bodyweight lifts with a next step from his log, by name, with the card's own line (4 Dec 2026). */
  bodyweightNext?: ReadonlyMap<string, string>
  /** Today's lifts the card is asking about ("That looked easy last time..."), by name, with the question (playbook). */
  easyAsk?: ReadonlyMap<string, string>
  /** For his stuck lifts, the number the card names (todays-card-weights.ts cardGoalReps), by name. */
  goals?: ReadonlyMap<string, number>
  /** Today's lifts where he has ANSWERED that question on the card, by name, with the weight he picked (N2). */
  easyPicked?: ReadonlyMap<string, number>
}

/**
 * TODAY'S CARD, READ FOR THE COACH: the card's own weights (todaysCardWeights) become the live facts. Its `loads` hold
 * every lift the log decides, a lift priced from a RELATED lift included; only those with no `related` note are his own
 * history (the lead's review of round 7, M6: a never-logged bench reached the coach as "from your own logged sets").
 */
export function liveLoadFactsFromCard(
  card: { loads: Record<string, number>; notes: Record<string, { note?: string; staleEased?: boolean; related?: string; firstTime?: boolean; bodyweight?: unknown; easyAsk?: EasyAsk }> },
  breakEases: boolean,
  /** The steps he picked today on the card (todays-card-weights readEasySteps): an answered question is no longer asked. */
  picked: Record<string, number> = {},
): LiveLoadFacts {
  const answered = new Map(Object.entries(card.notes).flatMap(([name, n]) => {
    const kg = pickedEasyStep(n.easyAsk, picked[name])
    return kg == null ? [] : [[name, kg] as [string, number]]
  }))
  return {
    breakEases,
    fromLog: new Set(Object.keys(card.loads).filter(name => !card.notes[name]?.related && !card.notes[name]?.firstTime)),
    staleEased: new Set(Object.entries(card.notes).filter(([, n]) => n.staleEased).map(([name]) => name)),
    related: new Map(Object.entries(card.notes).flatMap(([name, n]) => n.related ? [[name, n.related] as [string, string]] : [])),
    bodyweightNext: new Map(Object.entries(card.notes).flatMap(([name, n]) => n.bodyweight && n.note ? [[name, n.note] as [string, string]] : [])),
    easyAsk: new Map(Object.entries(card.notes).flatMap(([name, n]) => n.easyAsk && !answered.has(name) ? [[name, easyAskQuestion(n.easyAsk)] as [string, string]] : [])),
    easyPicked: answered,
  }
}

/** Fields read off a row, so a pricing change elsewhere (a related lift) reaches the coach without a new import. */
type Row = Pick<Exercise, 'name' | 'load_source' | 'load_from_log' | 'weight_set_by_user' | 'suggested_load_kg'> & {
  /** Builder A2's related-lift pricing: the logged lift this one was priced from. */
  load_source_from?: string
}

export function coachLoadSourceKey(ex: Row, calibrationWeek: boolean, live: LiveLoadFacts = {}): CoachLoadSourceKey {
  if (live.breakEases) return 'eased_break'
  if (live.staleEased?.has(ex.name)) return 'eased_lift'
  if (ex.weight_set_by_user) return 'set_by_you'
  // A related-lift price outranks "his log": the card's loads carry both, and a lift he has never logged must never
  // be called his own history (the lead's review of round 7, M6).
  if (live.related?.has(ex.name)) return 'related_lift'
  if ((ex.load_source as string | undefined) === 'related_lift') return 'related_lift'
  const stored = ex.load_source as string | undefined
  // TODAY'S CARD priced from his log is his history; a week AHEAD the plan forecast is the plan's forecast, even over a
  // row that also holds a weight he lifted (N3: the forecast only raises it, so the number is not one he has lifted).
  if (live.fromLog?.has(ex.name)) return 'history'
  if (stored === 'log_forecast') return 'log_forecast'
  if (ex.load_from_log) return 'history'
  // A later block priced from the testing week's build-up is an ESTIMATE, never his history (M2).
  if (stored === 'ramp_estimate') return 'ramp_estimate'
  // A week ahead re-forecast from his log is the plan's forecast, never his history (item 5).
  if (stored === 'log_forecast') return 'log_forecast'
  if (stored === 'known_weight') return 'told'
  if (stored === 'assumed_body') return 'starting_light'
  return calibrationWeek ? 'testing_week' : 'estimate'
}

/** The source in plain words, as the coach may say it. Never a periodisation reason: the source IS the reason. */
export function coachLoadSourceWords(key: CoachLoadSourceKey, ex: Row): string {
  switch (key) {
    case 'eased_break': return 'eased after your break: deliberately lower than before, it climbs back from the next session'
    case 'eased_lift': return 'eased because you have not done this lift lately'
    case 'set_by_you': return 'the weight you set yourself for this week'
    case 'history': return 'from your own logged sets of this lift'
    case 'related_lift': return ex.load_source_from
      ? `worked out from your logged ${ex.load_source_from}, since this lift has no history of its own yet`
      : 'worked out from related lifts you have logged, since this lift has no history of its own yet'
    case 'told': return 'from the working weight you gave the app at setup'
    case 'starting_light': return 'starting light on purpose: some body details are missing, so it is a low floor, not a target'
    case 'ramp_estimate': return 'estimated from your testing week: worked out from the sets you built up to, an estimate until you lift it'
    case 'log_forecast': return "the plan's forecast from your own logged sets: about a step a week from what you lifted, a target until you lift it"
    case 'testing_week': return 'a testing-week starting weight: an estimate to work up from, the week finds your real number'
    case 'estimate': return 'an estimate from your body weight, age and experience: there are no logged sets of this lift to go on yet'
    case 'bodyweight': return 'bodyweight, no weight to explain'
  }
}

export interface CoachLiftDose {
  name: string
  day: string
  sets: number
  reps: string
  /** Seconds, or null for a superset partner ("alternate") or an unreadable rest. */
  rest_s: number | null
  kg: number | null
  source: CoachLoadSourceKey
  source_words: string
}

/** Today's kg as the card shows it (item 10): the card's row when read; else the plan's, except a ramp row, which the card
 *  may stand down (the discount), so it is not known. */
function todaysKg(ex: Exercise, rows: readonly Exercise[] | null | undefined): number | null {
  const shown = rows?.find(r => r.name === ex.name)
  if (shown) return shown.suggested_load_kg ?? null
  return ex.calibration_ramp ? null : ex.suggested_load_kg ?? null
}

function restSeconds(rest: string | undefined): number | null {
  if (!rest) return null
  const m = /^\s*(\d+)\s*s\s*$/i.exec(rest) ?? /^\s*(\d+)\s*sec/i.exec(rest)
  if (m) return Number(m[1])
  const min = /^\s*(\d+(?:\.\d+)?)\s*min/i.exec(rest)
  return min ? Math.round(Number(min[1]) * 60) : null
}

/**
 * Every loaded lift of the week, once each (today's row first, so today's live source wins), with its dose and its
 * source. A lift with no weight (bodyweight, a primer) is left out: there is no number to explain. The live facts
 * (a break's easing, his log) apply to TODAY's row only, as on the card: another day shows the plan's own source.
 */
export function buildCoachLiftDoses(input: {
  days: WorkoutDay[]
  todayDayName: string | null
  calibrationWeek: boolean
  live?: LiveLoadFacts
  /**
   * TODAY'S ROWS AS THE CARD SHOWS THEM (todays-card-weights.ts todaysCardRows; Builder B7, item 10): today's kg is the
   * card's own answer, so a first ramp the card stood down (the testing week's discount) is never quoted at the stored,
   * undiscounted estimate. Null: not read in time; a ramp row of today's then has no kg (not known), never the stored one.
   */
  todayRows?: readonly Exercise[] | null
}): CoachLiftDose[] {
  const ordered = [...input.days].sort((a, b) => Number(b.day === input.todayDayName) - Number(a.day === input.todayDayName))
  const seen = new Set<string>()
  const out: CoachLiftDose[] = []
  for (const d of ordered) {
    const isToday = d.day === input.todayDayName
    for (const ex of d.exercises ?? []) {
      const live = isToday ? (input.live ?? {}) : {}
      // TODAY'S BODYWEIGHT LIFTS WITH A NEXT STEP (4 Dec 2026, bodyweight-progression.ts): the coach is told the card's
      // own line, so "why haven't my pull-ups gone up?" is answered from his log, never from a story.
      const bwNext = ex.suggested_load_kg == null ? live.bodyweightNext?.get(ex.name) : undefined
      if (bwNext && !seen.has(ex.name)) {
        seen.add(ex.name)
        out.push({
          name: ex.name, day: d.day, sets: ex.sets, reps: String(ex.reps), rest_s: restSeconds(ex.rest), kg: null,
          source: 'bodyweight', source_words: `bodyweight, so it moves on from his own log: more reps, and added weight only where this week of the plan would load it (a deload, testing week or first session back keeps the plan's own week). Next step today, from his last session: ${bwNext}`,
        })
        continue
      }
      if (ex.suggested_load_kg == null || seen.has(ex.name)) continue
      seen.add(ex.name)
      const key = coachLoadSourceKey(ex, input.calibrationWeek, live)
      const from = live.related?.get(ex.name)
      out.push({
        name: ex.name, day: d.day, sets: ex.sets, reps: String(ex.reps), rest_s: restSeconds(ex.rest),
        kg: isToday ? todaysKg(ex, input.todayRows) : ex.suggested_load_kg ?? null, source: key,
        source_words: coachLoadSourceWords(key, from ? { ...ex, load_source_from: from } : ex)
          // THE CARD IS ASKING (his playbook): the coach offers the same choice in the same words, never a third number.
          + (live.easyAsk?.get(ex.name) ? `. Today the card asks him: "${live.easyAsk.get(ex.name)}" He picks on the card; if he asks about this weight, offer the same two steps, never another number` : '')
          // HE ANSWERED IT (N2): the card shows the step he picked, and so does this row's kg; never ask again.
          + (live.easyPicked?.has(ex.name) ? `. He picked ${live.easyPicked.get(ex.name)} kg today on the card's "That looked easy" question: that is today's weight` : ''),
      })
    }
  }
  return out
}

/**
 * WHAT TODAY'S CARD HOLDS FOR EACH LIFT, for a set he tells the coach without a weight (22 Dec 2026; the server reads it
 * through _shared/today-card-weight.ts): the set he just logged where there is one, as the card's next box carries it, else
 * the row's own weight. Null rows (not read in time) send none, and the server falls back as before.
 */
export function cardWeightsForChat(rows: readonly Exercise[] | null | undefined, setsFor: (exerciseId: string, name: string) => readonly CarrySet[]): CardWeight[] {
  return (rows ?? []).map(ex => {
    const logged = setsFor(ex.id ?? getExerciseId(ex.name), ex.name)
    const next = Math.max(0, ...logged.map(s => s.set_number)) + 1
    const carry = carriedWeightFor(next, logged, ex.per_set_load?.map(s => s.load_kg))
    const belt = getExerciseEntry(ex.name)?.accepts_added_load === true
    const plan = ex.per_set_load?.map(s => s.load_kg)
    const kg = carry ? (carry.kg > 0 ? carry.kg : null) : plan?.[next - 1] ?? ex.suggested_load_kg ?? null
    if (belt) return { name: ex.name, kg: null, added_kg: carry ? kg : ex.suggested_added_load_kg ?? null, belt: true }
    // SET BY SET WHERE THE ROW BUILDS UP (22 Dec 2026), each as its own box holds it, and the server takes the one for the set.
    const each = plan && new Set(plan).size > 1 ? plan.map((own, i) => { const c = carriedWeightFor(i + 1, logged, plan); return c && c.kg > 0 ? c.kg : own }) : null
    return { name: ex.name, kg, ...(each ? { per_set: each } : {}) }
  })
}

/** THE LIFTS THAT TAKE A BELT, by name, sent every turn: a rest day or a card not read in time has no rows to say so. */
export function beltLiftNames(): string[] {
  return EXERCISE_DATABASE.filter(e => e.accepts_added_load === true).map(e => e.name)
}
