// ---------------------------------------------------------------------------
// A QUESTION IS NEVER ANSWERED WITH A BARE QUESTION (5 Dec 2026; the lead, on Ashley's "fix the principle, not only my
// example").
//
// His report: "I want to lose fat and also improve my cardio for muay thai. How can I best do that?" got only "How many
// cardio days a week: none, one, two or three?". Traced: the coach reached for a change tool; the app refused the call
// (a number he never said, an unreadable value), and the app's refusal, often a question, REPLACED the whole turn,
// throwing away the coach's answer-first text (his 16 Nov ruling "Answer, then offer"). Any tool whose builder can
// refuse had the same shape.
//
// ONE PLACE, the chat's refusal path (`refusalTurn`), so every tool, a new one included, keeps the coach's answer on a
// question; and for the settings a question is ABOUT, the app adds its own recommendation (worked out from his profile,
// CSCS) or a plain "how to decide" line, and buttons where the options are few. `test:refusal-turn` holds every action
// in COACH_ACTIONS to an entry here (a plan-family action has no default, so a new one fails until it gets one).
//
// THE RECOMMENDATIONS ARE THE SESSION'S, CSCS delegation (recorded in BACKLOG with the basis), except cardio days, which
// are the lead's ruling (cardio-days-advice.ts).
// ---------------------------------------------------------------------------
import type { UserProfile } from '@/lib/types'
import { COACH_ACTIONS, type ActionFamily } from '@/lib/offer-rules'
import { asksHowOrWhat } from '@/lib/cardio-days-advice'
import { sportSessionsAWeek } from '@/lib/cardio-days'
import { derivedStepsTargetFor } from '@/lib/steps-target'
import { WATER_TARGET_MIN_ML, WATER_TARGET_MAX_ML } from '@/lib/water-units'
import { waitsForGp } from '@/lib/gp-hold'
import { isPregnant } from '@/lib/health-conditions'

type P = Partial<UserProfile>

export interface Decide {
  /** The app's own lines, before its question. */
  lines: string[]
  /** Buttons, the recommended first and marked; only where the options are few. */
  chips?: string[]
}

export type DecideEntry =
  /** A recommendation worked out from his profile (and his words), or a "how to decide" line. */
  | { decide: (profile: P, args: Record<string, unknown>, said: string) => Decide | null }
  /** The builder already writes the whole answered turn (the reply goes out as it is). */
  | { builderAnswers: string }
  /** Its refusals never ask him to choose a setting: a which-one, a fact he knows, a "nothing to change". */
  | { none: string }

// ---------------------------------------------------------------------------
// The recommendations (CSCS, the session's; basis in BACKLOG, 5 Dec 2026)
// ---------------------------------------------------------------------------

/**
 * SESSION LENGTH, from goal and experience: a beginner's first months fit 30-45 minutes (their working sets are capped
 * at 18 and a short warm-up does); past that, muscle gain and functional training want 45-60 for the volume; fat loss
 * 45-60 (lifting plus a short finisher); a conditioning goal 30-45 of hard work. Longer than 60 is volume most people
 * cannot recover from three or more times a week.
 */
export function recommendedSessionLength(p: P): { value: string; label: string; why: string } {
  if (p.training_experience === 'beginner') return { value: '30-45', label: '30-45 minutes', why: 'while you are new, that fits all the work your body can use, with a proper warm-up' }
  if (p.fitness_goal === 'conditioning') return { value: '30-45', label: '30-45 minutes', why: 'hard conditioning works best kept short and sharp' }
  return { value: '45-60', label: '45-60 minutes', why: p.fitness_goal === 'fat_loss' ? 'enough for your lifting plus a short finisher, and the calorie target does the fat loss' : 'enough working sets for every muscle without running so long you cannot recover' }
}

/**
 * TRAINING DAYS, from recovery and sport: four lifting days suit most; three for a beginner, low recovery, or someone
 * whose sport already takes two or more hard sessions (one sport session counts like a hard day); five only with high
 * recovery and no sport. Always at least one full rest day.
 */
export function recommendedTrainingDays(p: P): { days: number; why: string } {
  const sport = sportSessionsAWeek({ concurrent_activities: p.concurrent_activities ?? [] })
  if (p.training_experience === 'beginner') return { days: 3, why: 'three full-body days let a beginner recover and still progress every week' }
  if (sport >= 2) return { days: 3, why: `your ${sport} sport sessions are hard days too, so three in the gym keeps a full rest day` }
  if (p.recovery_capacity === 'low') return { days: 3, why: 'with your recovery as it is, three days you can repeat beat five you cannot' }
  if (p.recovery_capacity === 'high' && sport === 0) return { days: 5, why: 'your recovery can take five, with two full rest days' }
  return { days: 4, why: 'four days covers every muscle twice a week with rest between' }
}

/** WATER, from body weight: about 35 ml per kg a day from drinks, more on hot days and when you sweat (EFSA's adequate
 *  intakes sit around 2.0-2.5 L of drinks for most adults). In whole cups, inside the app's range. */
export function recommendedWaterMl(p: P): number | null {
  if (!p.weight_kg || !(p.weight_kg > 0)) return null
  const raw = p.weight_kg * 35 + (isPregnant(p) ? 300 : 0)
  return Math.min(WATER_TARGET_MAX_ML, Math.max(WATER_TARGET_MIN_ML, Math.round(raw / 250) * 250))
}

/** STEPS: the app's own band for his activity level, raised to 8,000 for fat loss (everyday walking is the cheapest
 *  extra energy and costs no recovery). */
export function recommendedSteps(p: P): number {
  const band = derivedStepsTargetFor(p.activity_level ?? null)
  return p.fitness_goal === 'fat_loss' ? Math.max(band, 8000) : band
}

/** MEALS A DAY: three suits most people; four when the day's calories are high (over 2,800), because smaller plates
 *  are easier to eat and spread the protein; two only by preference. */
export function recommendedMealsPerDay(p: P): number {
  return (p.calorie_target ?? 0) > 2800 ? 4 : 3
}

const litres = (ml: number) => `${(ml / 1000).toFixed(ml % 1000 === 0 ? 0 : ml % 500 === 0 ? 1 : 2)} litres`

const PROFILE_FIELD: Record<string, (p: P) => Decide | null> = {
  step_target: p => { const n = recommendedSteps(p); return { lines: [`I'd aim for ${n.toLocaleString('en-GB')} steps a day: everyday walking is extra energy that costs your recovery nothing${p.fitness_goal === 'fat_loss' ? ', which helps fat loss' : ''}.`], chips: [`${n.toLocaleString('en-GB')} steps (recommended)`] } },
  meals_per_day: p => { const n = recommendedMealsPerDay(p); return { lines: [`I'd go with ${n} meals: ${n === 4 ? 'your calories are high, so smaller plates are easier to eat and spread your protein' : 'it spreads your protein well and suits most days'}.`], chips: [`${n} meals (recommended)`, ...[2, 3, 4].filter(m => m !== n).map(m => `${m} meals`)] } },
  snacks: () => ({ lines: ['Snacks help when your calories are high or the gaps between meals are long; with three good meals you can go without.'] }),
  cuisines: () => ({ lines: ["Pick the ones you'd happily eat twice a week: they steer which dishes I suggest, never your targets."] }),
  experience: () => ({ lines: ['Beginner is under six months of steady lifting; experienced is a year or more with good form on the main lifts. In between, pick the lower one: the plan finds your real weights in week one.'] }),
  recovery: () => ({ lines: ['Think of a normal week: sleep, stress and how sore you stay. If you are still sore when the next session comes round, pick the lower one.'] }),
  conditioning: () => ({ lines: ['This is only how much you enjoy cardio; your goal decides how much your plan holds.'] }),
  activity_level: () => ({ lines: ['Count your day outside training: a desk job with little walking is the lowest, on your feet most of the day is the highest.'] }),
  cooking_time: () => ({ lines: ['Pick the time you really have on a weekday evening; quicker means fewer ingredients, never smaller portions.'] }),
  breakfast_style: () => ({ lines: ['Pick what you would actually eat at that hour; it only changes which breakfasts I suggest.'] }),
}

const plan = (line: string): DecideEntry => ({ decide: () => ({ lines: [line] }) })

/** Every coach action, by name. A plan-family action has no default (test:refusal-turn fails until it has one). */
const ENTRIES: Record<string, DecideEntry> = {
  propose_cardio_days: { builderAnswers: 'the cardio-days builder writes the answer, the recommendation and the buttons itself (cardio-days-advice.ts)' },
  propose_session_length: { decide: p => { const r = recommendedSessionLength(p); return { lines: [`For you I'd go with ${r.label}: ${r.why}.`], chips: [`${r.label} (recommended)`] } } },
  propose_schedule_change: { decide: p => { const r = recommendedTrainingDays(p); return { lines: [`For your week I'd train ${r.days} days: ${r.why}. Tell me which days suit you and I'll rebuild around them.`] } } },
  propose_water_target: { decide: p => { const ml = recommendedWaterMl(p); return ml ? { lines: [`For your weight I'd aim for about ${litres(ml)} a day from drinks, a bit more on hot days or when you sweat a lot.`], chips: [`${litres(ml)} (recommended)`] } : { lines: ['About 35 ml per kilo of body weight a day from drinks is a good start, a bit more on hot days.'] } } },
  propose_profile_answer: { decide: (p, args) => PROFILE_FIELD[String(args.field ?? '')]?.(p) ?? null },
  propose_enjoyed_training: plan("Pick what you'd look forward to: circuits and HIIT shape your conditioning, classes can take one of your training days, and jump training goes before your leg lifts once it's safe for you."),
  propose_running_goal: plan('A race date lets the plan count back the weeks to it; with no race, I build towards the distance with no deadline.'),
  propose_macro_split: plan('Higher protein suits fat loss and muscle gain, higher carb suits lots of hard conditioning, balanced suits most; your calories stay the same whichever you pick.'),
  propose_concurrent_activity: plan('Tell me the days and how hard it is; I count it as training so the gym work fits around it.'),
  propose_style_change: plan('Pick the style you will actually turn up for: the best plan is the one you keep doing.'),
  propose_goal_change: plan('Pick the one thing you want most in the next three months; the plan and your calories both follow it.'),
  propose_injury_as_lasting: plan('If it has been there more than a couple of weeks or keeps coming back, keep it on your injuries list; a one-off niggle just needs a few easier days.'),
  propose_injury_adaptation: { none: 'pain is triaged by its own three questions (edit-reason.ts); the app adds no advice line to it' },
  propose_injury_recovered: { none: 'it says what is on the injuries list: a fact, not a setting' },
  propose_equipment_adaptation: plan('Tell me the kit you have this week; a short trip away changes only those days, never your plan for good.'),
  propose_volume_change: plan('If you finish sessions wrecked or sore for days, go lighter; if every session feels easy and you are recovering well, go heavier.'),
  propose_kit_change: plan('Tell me only the kit you can use every week; the plan is built from it.'),
  propose_plan_pause: plan('Pause when you cannot train for a week or more; a few missed days just carry on.'),
  propose_plan_restart: plan('After twelve weeks or more off, a restart with a testing week finds your weights again safely.'),
  propose_plan_update: plan('An update rebuilds only the weeks ahead with the latest programming; you keep your week, your logs and your weights.'),
  propose_block_decision: plan('A block mostly missed is repeated before the plan steps up; tiredness building up gets a lighter week; a busy week keeps the main lifts.'),
  propose_readiness_lighter: plan('One poor night or sore legs alone is a normal training day; two bad answers together, or a flat picture overall, is when a lighter session today pays off.'),
  propose_meals_elsewhere: plan('Tell me which meals are cooked for you and on which days; I count them and plan the rest around them.'),
  propose_freestyle_day: plan('One freestyle day a week is plenty: keep protein up and the calories roughly in range.'),
  propose_lift_effort: plan('Too easy means you could have done three or more extra reps; too hard means the last reps broke form.'),
  propose_cardio_session: plan('An easy session fits any day; keep a hard one away from the day before heavy legs.'),
  propose_eating_out: plan('Say whether it is a light, normal or big night out and I size the rest of your day around it.'),
}

/** Families whose refusals ask WHICH thing or say what is already so, never a setting to decide. */
const FAMILY_NONE: Partial<Record<ActionFamily, string>> = {
  logging: 'a log refusal asks what was done or which entry: a fact he knows, not a choice',
  memory: 'a memory refusal says what was saved or asks what he meant: nothing to decide',
  shopping: 'a shopping-list refusal names the item or the list: nothing to decide',
  exercise: 'an exercise refusal asks which exercise, or says why that one cannot go there: a fact, not a setting',
  meals: 'a meal refusal asks which meal or which food, or says why it cannot: a fact, not a setting',
  day: 'a day refusal says what is on that day or asks which day: a fact, not a setting',
}

/** The entry for a coach action: its own, else its family's default; a plan action has no default. */
export function decideEntryFor(kind: string): DecideEntry | null {
  if (ENTRIES[kind]) return ENTRIES[kind]
  const family = COACH_ACTIONS[kind]?.family
  const none = family ? FAMILY_NONE[family] : undefined
  return none ? { none } : null
}

const quick = (chips: string[]) => chips.length > 0 ? `\n[QUICK_REPLIES: ${chips.map(c => `"${c}"`).join(' | ')}]` : ''

/**
 * THE REFUSAL PATH'S ONE TURN. On a turn where he ASKED (how / what / should), the coach's answer stays first, then the
 * app's recommendation or how-to-decide line, then the app's own refusal (the question), with buttons where there are
 * few options. On anything else the refusal goes out as it is. Never a bare question in place of an answered turn.
 */
export function refusalTurn(o: { kind: string; args?: Record<string, unknown> | null; said: string; answer?: string | null; refusal: string; profile: P }): string {
  if (!asksHowOrWhat(o.said)) return o.refusal
  // WAITING FOR A GP (gp-hold.ts): the app's own recommendation of sessions, days, styles and cardio is not said to him. The
  // server's reply door cannot take it out, since this turn is written on the phone.
  if (waitsForGp(o.profile) && !['meals', 'shopping'].includes(COACH_ACTIONS[o.kind]?.family ?? '')) return o.refusal
  const entry = decideEntryFor(o.kind)
  if (entry && 'builderAnswers' in entry) return o.refusal
  const decide = entry && 'decide' in entry ? entry.decide(o.profile, o.args ?? {}, o.said) : null
  // A refusal that already carries the app's buttons keeps them; ours go on only when it has none.
  const hasChips = /\[QUICK_REPLIES:/.test(o.refusal)
  const answer = (o.answer ?? '').trim()
  const lines = (decide?.lines ?? []).filter(l => l.trim())
  const parts = [answer, ...lines, o.refusal.trim()].filter(Boolean)
  return `${parts.join('\n\n')}${hasChips ? '' : quick(decide?.chips ?? [])}`
}

/** The same recommendations, one line for the coach, so a prose answer gives the app's numbers, never its own. */
export function recommendationsContextLine(p: P): string {
  const len = recommendedSessionLength(p)
  const days = recommendedTrainingDays(p)
  const water = recommendedWaterMl(p)
  return `The app's recommendations for them (quote these when they ask how long, how often or how much): sessions ${len.label} (${len.why}); ${days.days} training days a week (${days.why}); ${water ? `about ${litres(water)} of drinks a day; ` : ''}${recommendedSteps(p).toLocaleString('en-GB')} steps a day; ${recommendedMealsPerDay(p)} meals a day.`
}
