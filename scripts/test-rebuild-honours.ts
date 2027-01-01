/**
 * A REBUILD HONOURS WHAT SHE ASKED AND WHAT SHE HAS DONE — run 5 of the live-app test, 11 Oct 2026 (H28, H27).
 *
 * Mid-session on a Sunday she borrowed a session onto (a rest day on her plan), she asked the coach for
 * Mon/Wed/Fri/Sun "from next week". The rebuild started today, replaced the session in progress, handed back a lift
 * she had swapped out, reset a weight the plan had moved up to, and its card said none of it. Her rule, built here:
 * a rebuild honours the date asked for, never touches a day already trained or a session in progress, carries bans,
 * swaps, active temporary changes and logged weights through, and its card lists everything else it will change;
 * Undo says it undid. And H27: ending a temporary change early works by asking, and the generic "I couldn't find
 * that" is never the answer to a request the app understands.
 *
 *   1  the guard judges a day the plan never had by its DATE (today trained, a session running)
 *   2  the start she asked for ("next week", a date, today), and a refusal past the plan's end
 *   3  a rebuild leaves every row before that start exactly as it was
 *   4  a rebuild carries her swap and an earned weight through
 *   5  the card is read off the rebuild: start, days, what arrives, what leaves, weights
 *   6  the wiring: every coach rebuild runs the trial, the seed reaches confirm, kit changes are carried
 *   7  H27: the coach can end a temporary change; refusals in words; no silent success; Undo retitles
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { rebuildAgainstProfile, untrainedPlanContext, restoreDisplacedSessions, type PlanEditContext } from '../src/lib/plan-adaptations'
import { buildDayGuard, planDayDate, type PlanCalendar } from '../src/lib/plan-guard'
import { NO_ACTIVE_ADAPTATIONS } from '../src/lib/effective-constraints'
import { resolveRebuildStart, describeRebuild } from '../src/lib/rebuild-card'
import { getReplacementCandidates, swapExerciseInMesocycle } from '../src/lib/mesocycle-edit'
import { RECEIPTS_UNDONE } from '../src/lib/coach-voice'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

const ROOT = join(import.meta.dirname, '..')
let failures = 0
let checks = 0
function check(label: string, condition: boolean, extra?: unknown) {
  checks++
  if (condition) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const quiet = console.log
const loud = console.warn
async function silently<T>(fn: () => T | Promise<T>): Promise<T> { console.log = () => {}; console.warn = () => {}; try { return await fn() } finally { console.log = quiet; console.warn = loud } }
const code = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

const sam = {
  id: undefined, age: 34, gender: 'male', height_cm: 180, weight_kg: 82, activity_level: 'moderate', fitness_goal: 'fat_loss',
  preferred_time: 'evening', bmr: 1800, tdee: 2500, equipment_access: 'minimalist', injuries: [],
  training_style: 'bodybuilding', training_experience: 'intermediate', session_duration_preference: '30-45',
  workout_split_preference: 'ai_recommendation', max_dumbbell_kg: 24,
  training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    .map(d => ({ day: d, available: ['Monday', 'Tuesday', 'Thursday', 'Saturday'].includes(d) })),
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile
const newDays = { ...sam, training_days: sam.training_days!.map(d => ({ ...d, available: ['Monday', 'Wednesday', 'Friday', 'Sunday'].includes(d.day) })) } as UserProfile

async function main() {
  setRandomSource(seededRngFromKey('run5:sam'))
  const plan: MesocycleWeek[] = await silently(() => generateMesocycle(sam))
  resetRandomSource()
  // The plan began on Monday 5 Oct 2026; run 5 was Sunday 11 Oct, the last day of week 1.
  const CREATED = new Date(2026, 9, 5, 0, 0, 0).toISOString()
  const SUN = '2026-10-11'
  const cal = (today: string): PlanCalendar => ({ planCreatedAt: CREATED, today, moves: [] })
  const ctx = (today: string, logged: string[] = [], extra: Partial<PlanEditContext> = {}): PlanEditContext => ({
    isProtected: buildDayGuard(plan, { ...cal(today), loggedDates: logged, closedDates: [] }),
    constraints: NO_ACTIVE_ADAPTATIONS, calendar: cal(today), constrainedUntil: null, ...extra,
  })
  const hasDay = (w: number, d: string) => !!plan.find(x => x.week_number === w)?.days.some(x => x.day === d)

  console.log('\n1. A day the plan never had is judged by its date')
  {
    check('the fixture: week 1 has no Sunday session (she borrowed one onto it)', !hasDay(1, 'Sunday'), plan[0].days.map(d => d.day))
    check('planDayDate: week 1 Sunday is 11 Oct, week 2 Monday 12 Oct', planDayDate(CREATED, 1, 'Sunday') === SUN && planDayDate(CREATED, 2, 'Monday') === '2026-10-12')
    const plan2 = { ...ctx('2026-10-08') }
    check('a plan begun midweek counts its week from that day, not Monday', planDayDate(new Date(2026, 9, 8, 9, 0, 0).toISOString(), 1, 'Monday') === '2026-10-12')
    void plan2
    check('TODAY, TRAINED (sets logged on a borrowed session): a new Sunday row may not be written', ctx(SUN, [SUN]).isProtected(1, 'Sunday') === true)
    check('...today with nothing logged is still open', ctx(SUN).isProtected(1, 'Sunday') === false)
    check('...a day before today is history', ctx(SUN).isProtected(1, 'Wednesday') === true)
    check('...and a day later in the plan is open', ctx(SUN).isProtected(2, 'Wednesday') === false)
    // A plan begun on a THURSDAY: its week 1 runs Thu 8 to Wed 14 Oct. On Sunday 11 Oct, a Wednesday the plan never
    // had (a day a rebuild adds) is three days AHEAD — it read as past when weekdays were compared Monday-first.
    const THU_START = new Date(2026, 9, 8, 9, 0, 0).toISOString()
    const noWednesday = plan.map(w => (w.week_number === 1 ? { ...w, days: w.days.filter(d => d.day !== 'Wednesday') } : w))
    const midweek = buildDayGuard(noWednesday, { planCreatedAt: THU_START, today: SUN, moves: [], loggedDates: [], closedDates: [] })
    check('in a plan begun midweek, a new day later in the live week is open', midweek(1, 'Wednesday') === false)
    // No start date to count from: the live week is judged by weekday, and today only once trained.
    const noStart = (logged: string[]) => buildDayGuard(plan, { planCreatedAt: undefined, today: SUN, moves: [], loggedDates: logged, closedDates: [] })
    check('with no start date, today is open until trained...', noStart([])(1, 'Sunday') === false)
    check('...and protected once it is', noStart([SUN])(1, 'Sunday') === true)
    const src = code('src/lib/plan-edit-context.ts')
    check('a session running today counts as today trained, sets or not', /getActiveSessionRecord\(profile\.id, today\)\?\.status === 'running'\) \{?\s*logged\.add\(today\)/.test(src))
  }

  console.log('\n2. When it starts')
  {
    const at = { liveWeek: 1, today: SUN, planCreatedAt: CREATED, totalWeeks: plan.length }
    const next = resolveRebuildStart('next_week', at)
    check('"next week" starts the next PLAN week, on its first date', !('refusal' in next) && next.fromWeek === 2 && next.fromDate === '2026-10-12', next)
    check('...and says the date in words', !('refusal' in next) && /Mon 12 Oct/.test(next.said), next)
    const none = resolveRebuildStart(undefined, at)
    check('nothing said is from today', !('refusal' in none) && none.fromWeek === 1 && none.fromDate === SUN && none.said === 'from today', none)
    const named = resolveRebuildStart('2026-10-21', at)
    check('a named date starts there, in its own plan week', !('refusal' in named) && named.fromDate === '2026-10-21' && named.fromWeek === 3, named)
    const past = resolveRebuildStart('2026-10-01', at)
    check('a date already past is today, never yesterday', !('refusal' in past) && past.fromDate === SUN, past)
    const last = resolveRebuildStart('next_week', { ...at, liveWeek: plan.length })
    check('"next week" in the last week is refused, not quietly made today', 'refusal' in last, last)
  }

  console.log('\n3. Nothing before the start is touched')
  const nextWeekCtx = { ...ctx(SUN, [SUN]), fromDate: '2026-10-12' }
  const rebuilt = await silently(() => rebuildAgainstProfile(newDays, [], plan, plan.map(w => w.week_number), nextWeekCtx, 'gate:run5'))
  {
    check('week 1 is exactly as it was (every row before 12 Oct)', rebuilt[0] === plan[0] || JSON.stringify(rebuilt[0].days) === JSON.stringify(plan[0].days))
    check('...and no session appears on today, the borrowed Sunday', !rebuilt[0].days.some(d => d.day === 'Sunday'))
    check('week 2 does take the new days', ['Monday', 'Wednesday', 'Friday', 'Sunday'].every(d => rebuilt[1].days.some(x => x.day === d && x.exercises.length > 0)), rebuilt[1].days.map(d => d.day))
    // ON A WEDNESDAY, nothing trained yet that week's rest: "from next week" must leave Thursday and Saturday as
    // they are, though nothing protects them but the date she asked for.
    const WED = '2026-10-07'
    const asked = await silently(() => rebuildAgainstProfile(newDays, [], plan, plan.map(w => w.week_number), { ...ctx(WED), fromDate: '2026-10-12' }, 'gate:run5'))
    check('on a Wednesday, "from next week" leaves this week\'s untrained Thursday and Saturday as they were', JSON.stringify(asked[0].days) === JSON.stringify(plan[0].days))
    const notAsked = await silently(() => rebuildAgainstProfile(newDays, [], plan, plan.map(w => w.week_number), ctx(WED), 'gate:run5'))
    check('...the contrast: from today they do change (the date is what held them)', JSON.stringify(notAsked[0].days) !== JSON.stringify(plan[0].days))
    const fromToday = await silently(() => rebuildAgainstProfile(newDays, [], plan, plan.map(w => w.week_number), ctx(SUN, [SUN]), 'gate:run5'))
    check('the contrast: from today with today trained, still no Sunday session written over hers', !fromToday[0].days.some(d => d.day === 'Sunday' && !hasDay(1, 'Sunday')))
    const fromTodayOpen = await silently(() => rebuildAgainstProfile(newDays, [], plan, plan.map(w => w.week_number), ctx(SUN), 'gate:run5'))
    check('...and with today untouched it is written (the guard is not just refusing everything)', fromTodayOpen[0].days.some(d => d.day === 'Sunday'))
  }

  console.log('\n4. Her swap and her weights come through')
  {
    // A swap made for the rest of the block, on week 2's first lift that has candidates.
    const week2 = plan[1]
    let target: { day: string; idx: number; from: string; to: string } | null = null
    for (const day of week2.days) {
      for (let i = 0; i < day.exercises.length && !target; i++) {
        const ex = day.exercises[i]
        if (ex.suggested_load_kg == null) continue
        const c = getReplacementCandidates(ex.name, sam, []).find(x => !day.exercises.some(e => e.name === x.exercise.name))
        if (c) target = { day: day.day, idx: i, from: ex.name, to: c.exercise.name }
      }
      if (target) break
    }
    check('the fixture has a loaded lift with a swap candidate', !!target, target)
    const swapped = target ? await silently(() => swapExerciseInMesocycle({ mesocycle: plan, profile: sam, currentWeekNumber: 2, dayName: target!.day, exIndex: target!.idx, newExercise: getReplacementCandidates(target!.from, sam, []).find(x => x.exercise.name === target!.to)!.exercise, scope: 'permanent' })) : plan
    const stamped = swapped[1].days.find(d => d.day === target?.day)?.exercises[target?.idx ?? 0]
    check('a swap records what it replaced on the row', stamped?.swapped_for === target?.from, stamped && { name: stamped.name, swapped_for: stamped.swapped_for })
    // Rebuild the same days (only the swap and loads are in question), from week 2.
    const again = await silently(() => rebuildAgainstProfile(sam, [], swapped, [2, 3, 4], { ...untrainedPlanContext(cal(SUN)), fromDate: '2026-10-12' }, 'gate:swap'))
    const names2 = again[1].days.flatMap(d => d.exercises.map(e => e.name))
    check('after the rebuild her choice is in the plan and the lift she swapped away is not', !!target && names2.includes(target.to) && !names2.includes(target.from), { names2 })
    // An earned weight: raise one loaded lift in week 3, rebuild, and it keeps at least that much at the same reps.
    const w3 = swapped[2]
    // A dumbbell lift well under her 24 kg limit, so the earned weight is one the kit can carry (a bag's strap limit
    // would clamp it, rightly, and the check would be measuring the clamp).
    // RE-ANCHORED 18 Nov 2026: "a pair written into a check is a fixture". The lift was the FIRST dumbbell lift in the
    // week inside the weight window; once two dumbbell lifts were re-priced that became an accessory the re-seeded
    // rebuild does not pick again, and both checks failed on a lift that was simply not there. The lift is now found by
    // the property the check needs: one the plain rebuild ALSO holds, at the same reps.
    const plain = await silently(() => rebuildAgainstProfile(sam, [], swapped, [3], { ...untrainedPlanContext(cal(SUN)), fromDate: '2026-10-19' }, 'gate:load'))
    const plainRows = plain[2].days.flatMap(d => d.exercises)
    const lifted = w3.days.flatMap(d => d.exercises.map((e, i) => ({ d: d.day, i, e }))).find(x => /Dumbbell/.test(x.e.name) && x.e.suggested_load_kg != null && x.e.suggested_load_kg >= 6 && x.e.suggested_load_kg <= 16 && !x.e.swapped_for
      && plainRows.some(e => e.name === x.e.name && e.reps === x.e.reps))
    check('the fixture has a dumbbell lift the rebuild keeps at the same reps (so an earned weight has somewhere to land)', !!lifted, w3.days.flatMap(d => d.exercises).filter(e => /Dumbbell/.test(e.name)).map(e => `${e.name} ${e.reps} ${e.suggested_load_kg}`))
    const earnedKg = lifted ? lifted.e.suggested_load_kg! + 4 : 0
    const earned = lifted ? swapped.map(w => w.week_number !== 3 ? w : { ...w, days: w.days.map(d => d.day !== lifted.d ? d : { ...d, exercises: d.exercises.map((e, i) => i === lifted.i ? { ...e, suggested_load_kg: earnedKg, suggested_load: `${earnedKg}kg` } : e) }) }) : swapped
    // K1 (the lead, 11 Dec 2026): an earned weight carries only on a road whose cause is not about load (loadCarries).
    const kept = await silently(() => rebuildAgainstProfile(sam, [], earned, [3], { ...untrainedPlanContext(cal(SUN)), fromDate: '2026-10-19', loadCarries: true }, 'gate:load'))
    const after = kept[2].days.flatMap(d => d.exercises).find(e => e.name === lifted?.e.name && e.reps === lifted?.e.reps)
    const fresh = await silently(() => rebuildAgainstProfile(sam, [], earned, [3], { ...untrainedPlanContext(cal(SUN)), fromDate: '2026-10-19' }, 'gate:load'))
    const freshKg = fresh[2].days.flatMap(d => d.exercises).find(e => e.name === lifted?.e.name && e.reps === lifted?.e.reps)?.suggested_load_kg
    check('...on a road about load (the default) the fresh weight stands, never his earned one', freshKg != null && freshKg < earnedKg, { freshKg, earnedKg })
    check('a weight the plan had moved up to is kept at the same reps (never back to the estimate) on a days or length change', !!lifted && !!after && (after.suggested_load_kg ?? 0) >= earnedKg - 2.5, { lift: lifted?.e.name, earnedKg, after: after?.suggested_load_kg })
    const plainKg = plainRows.find(e => e.name === lifted?.e.name)?.suggested_load_kg
    check('...the contrast: without the earned weight the rebuild prints less', plainKg != null && plainKg < earnedKg, { plainKg, earnedKg })
  }

  console.log('\n5. The card is read off the rebuild')
  {
    const start = resolveRebuildStart('next_week', { liveWeek: 1, today: SUN, planCreatedAt: CREATED, totalWeeks: plan.length })
    const lines = 'refusal' in start ? [] : describeRebuild(plan, rebuilt, { start, planCreatedAt: CREATED })
    check('it starts with the date asked for, in words', /^Starts from Mon 12 Oct, when your next training week starts/.test(lines[0] ?? ''), lines[0])
    check('...says which weeks it changes', /changes weeks 2 to \d+/.test(lines[0] ?? ''), lines[0])
    check('...and lists the first changed week day by day, with what each day was', lines.some(l => /^Week 2: .*Wed 14 Oct: .+ \(was rest\)/.test(l)), lines)
    const names = (w: MesocycleWeek[], from: number) => new Set(w.filter(x => x.week_number >= from).flatMap(x => x.days.flatMap(d => d.exercises.map(e => e.name))))
    const arrived = [...names(rebuilt, 2)].filter(n => !names(plan, 2).has(n))
    const left = [...names(plan, 2)].filter(n => !names(rebuilt, 2).has(n))
    check('...names what comes INTO the plan (the fixture has some)', arrived.length > 0 && lines.some(l => l.startsWith('New in your plan: ') && l.includes(arrived[0])), { arrived: arrived.slice(0, 3), lines })
    check('...and what LEAVES it', left.length > 0 && lines.some(l => l.startsWith('Leaves your plan: ') && l.includes(left[0])), { left: left.slice(0, 3), lines })
    check('a rebuild that changes nothing has no card lines (the caller refuses then)', describeRebuild(plan, plan, { start: start as never, planCreatedAt: CREATED }).length === 0)
  }

  console.log('\n6. Every coach rebuild runs the trial, and confirm runs the same plan')
  {
    const chat = code('src/components/ChatAssistant.tsx')
    const kinds = /const REBUILD_CARD_KINDS = new Set\(\[([^\]]+)\]\)/.exec(chat)?.[1] ?? ''
    check('the five rebuild tools are finished by the trial', ['propose_schedule_change', 'propose_session_length', 'propose_style_change', 'propose_goal_change', 'propose_concurrent_activity'].every(k => kinds.includes(`'${k}'`)), kinds)
    check('...the dispatcher calls it before a card is made', /REBUILD_CARD_KINDS\.has\(result\.proposal\.kind\)\)[\s\S]{0,200}await finishRebuildCard\(/.test(chat))
    check('...the trial is the confirm path itself, seeded', /rebuildFromCurrentWeek\(after, exerciseExclusions, mesocycle, start\.fromWeek, context, \{ fromDate: start\.fromDate, seedKey(?:, keep: [^}]*)? \}\)/.test(chat))
    check('...and the seed and start reach the payload confirm reads', /payload: \{ \.\.\.p, fromWeek: start\.fromWeek, fromDate: start\.fromDate, seedKey \}/.test(chat))
    const exec = code('src/lib/pending-action-executor.ts')
    const runs = (exec.match(/rebuildFromCurrentWeek\(updated, exclusions, mesocycle, payload\.fromWeek, context, \{ fromDate: payload\.fromDate, seedKey: payload\.seedKey(?:, (?:keep|loadCarries): [^}]*)? \}\)/g) ?? []).length
    // 7 since 13 Nov 2026: the running goal (strategy slice 6) is a seventh rebuild executor. 8 since 29 Nov 2026: cardio
    // days by chat (the lead's review of item 1, MUST 3) joined the same road. 9 since 15 Dec 2026: the training he
    // enjoys by chat (workout-types, executeEnjoyedTraining), the cardio days' road.
    check('every rebuild executor passes the start and the seed (9)', runs === 9, runs)
    check('...cardio days by chat is one of them, finished by the trial', kinds.includes("'propose_cardio_days'") && /executeCardioDays[\s\S]{0,900}seedKey: payload\.seedKey/.test(exec))
    const adapt = code('src/lib/plan-adaptations.ts')
    // Read inside the rebuild only: a TRAVEL substitution replaces the running travel kit on purpose, and the
    // kit list's own substitution sits beside it in the same file (11 Oct 2026, the kit-list merge).
    const rebuildBody = /export (?:async )?function rebuildAgainstProfile[\s\S]*?\n}\n/.exec(adapt)?.[0] ?? ''
    check('a temporary KIT change is carried through a rebuild, not dropped', rebuildBody.length > 0 && /constraintProfile\(clone, context\.constraints\)/.test(rebuildBody) && !/temporaryEquipment: null/.test(rebuildBody), rebuildBody.length)
    check('...for as long as any temporary change runs', /const injuryEnds = live\.map\(/.test(code('src/lib/plan-edit-context.ts')))
    check('the Profile rebuild offer lists the changes too, from the same seeded trial', /describeRebuild\(mesocycle, trial\.mesocycle/.test(code('src/App.tsx')) && /rebuildPlanFrom\(profile, rebuildPreview\?\.seedKey(?:, planInvalidation)?\)/.test(code('src/App.tsx')) && /onLatestPlan\(p\.id, mesocycle, async plan => \{\s*const result = await rebuildFromCurrentWeek\(p, effectiveExclusions, plan, currentWeek, context, \{ seedKey(?:, \.\.\.\(run\.fromDate \? \{ fromDate: run\.fromDate \} : \{\}\))?(?:, \.\.\.rebuildKeepFor\(p, cause\))? \}\)/.test(code('src/App.tsx')))
    const fn = code('supabase/functions/chat-gemini/index.ts')
    const withStarts = ['propose_schedule_change', 'propose_session_length', 'propose_style_change', 'propose_goal_change', 'propose_concurrent_activity']
      .filter(t => { const i = fn.indexOf(`name: "${t}"`); return i >= 0 && /starts: \{/.test(fn.slice(i, i + 4000)) })
    check('the coach can say when: all five tools take `starts`', withStarts.length === 5, withStarts)
    check('...and the function forwards it on all five', (fn.match(/starts: args\.starts/g) ?? []).length === 5)
    check('...and no longer claims "Weeks already underway or finished are never rewritten"', !/Weeks already underway or finished are never rewritten/.test(fn))
  }

  console.log('\n7. H27: ending a temporary change early, and refusals in words')
  {
    const chat = code('src/components/ChatAssistant.tsx')
    const at = chat.indexOf('const buildInjuryRecoveredProposal')
    const body = at >= 0 ? chat.slice(at, chat.indexOf('const buildEquipmentAdaptationProposal', at)) : ''
    check('the recovered builder never returns a bare null (every way out says why)', body.length > 500 && !/return null/.test(body))
    check('...with one temporary change running and no area named, it ends that one', /runningInjuries\.length === 1\)[\s\S]{0,80}injuryCode = runningInjuries\[0\]\.injury_code/.test(body))
    check('...and an area on the list AND being eased off ends both', /alsoEndAdaptationId: running\.id/.test(body) && /payload\.alsoEndAdaptationId[\s\S]{0,200}onEndAdaptation\(payload\.alsoEndAdaptationId\)/.test(chat))
    check('the temporary and lasting injury branches give their own reason', /else refusal = injuryAdaptationRefusal\(/.test(chat) && /That's already on your injuries list, so every plan already works around/.test(chat))
    check('the generic line is kept only for a proposal the client does not know', (chat.match(/I couldn't find that on your current plan/g) ?? []).length === 1 && /refusal: refusal \?\? UNKNOWN_PROPOSAL_REFUSAL, profile \}\), outcome: 'refused'/.test(chat))
    const app = code('src/App.tsx')
    const end = app.slice(app.indexOf('const handleEndAdaptation'), app.indexOf('const handleEndAdaptation') + 600)
    check('ending never reports success when it could not run', !/return null\s*\n\s*setEndingAdaptationId/.test(end) && /if \(endingAdaptationId\) return '/.test(end))
    const fn = code('supabase/functions/chat-gemini/index.ts')
    check('the coach is told its tool ends a temporary change early', /'end the two-week knee adjustment early'\) is ENDED TODAY/.test(fn) && /Never answer "I couldn't find that" for this/.test(fn))
    check('an undone card says so, not the old title', /title: RECEIPTS_UNDONE\.title, rows: \[\{ label: RECEIPTS_UNDONE\.label, detail: (?:m\.receipt\.kind === 'log_workout' \? (?:LOG_WORDS\.undoneDetail|\([^()]*(?:\([^()]*\))?[^()]*LOG_WORDS\.undoneDetail\)) : )?RECEIPTS_UNDONE\.detail\(m\.receipt\.title\) \}\]/.test(chat) && RECEIPTS_UNDONE.detail('Rescheduled') === 'That change was taken back. Everything is as it was before.')
    // RUN 7, M53: an old card's Undo was tapped after its ten minutes; the handler returned with nothing on screen
    // and the card went on reading "Rescheduled". Every way out of the undo now names its outcome.
    const coreAt = chat.indexOf('const undoReceiptCore = async')
    const core = coreAt >= 0 ? chat.slice(coreAt, chat.indexOf('const handleUndoReceipt = async', coreAt)) : ''
    const bare = core.match(/\breturn\s*(?:\n|\/\/|\}|$)/g) ?? []
    check('every way out of an undo names its outcome (no bare return)', core.length > 3000 && bare.length === 0, bare)
    // The detector, on something that should fail it, so it cannot go vacuous.
    // 'handled' means "this branch wrote its own card": the day swap and (20 Oct 2026) the calorie move between two meals,
    // which writes its put-back the same way, plus the no-token guard (no button). Each own-card arm is a setMessages
    // straight before its return.
    check('...and only the arms that write their own card (the day swap, the calorie move) end as "handled" (plus the no-Undo guard)', (core.match(/return 'handled'/g) ?? []).length === 3
      && (core.match(/setMessages\([\s\S]{0,1200}?\)\)\s*\n\s*return 'handled'/g) ?? []).length === 2 && /return \(!receipt\?\.undoToken \|\| !profile\.id\) return 'handled'|if \(!receipt\?\.undoToken \|\| !profile\.id\) return 'handled'/.test(core) && /setMessages\([\s\S]{0,900}\)\)\s*\n\s*return 'handled'/.test(core), (core.match(/return 'handled'/g) ?? []).length)
    check('...the bare-return detector fires on a bare return', (/\breturn\s*(?:\n|\/\/|\}|$)/.test('if (x) return\n')))
    check('...a window that has passed is said, not swallowed', (core.match(/if \(!isWithinUndoWindow\([^)]*\)\) return \{ refused: RECEIPTS_UNDONE\.tooLate, keep: false \}/g) ?? []).length === 8)
    const wrapAt = chat.indexOf('const handleUndoReceipt = async')
    const wrap = wrapAt >= 0 ? chat.slice(wrapAt, chat.indexOf('const isInterrupted', wrapAt)) : ''
    check('the wrapper catches a throw and says the undo failed', /catch \(err\) \{[\s\S]{0,120}out = \{ refused: RECEIPTS_UNDONE\.failed, keep: true \}/.test(wrap))
    check('...and puts a refusal on the card, keeping Undo only when a second tap can work', /label: RECEIPTS_UNDONE\.refusedLabel, detail: out\.refused \}\], undoToken: out\.keep \? m\.receipt\.undoToken : undefined/.test(wrap))
    check('the refusal sentences say nothing was changed', [RECEIPTS_UNDONE.tooLate, RECEIPTS_UNDONE.cannot, RECEIPTS_UNDONE.failed].every(t => /nothing was changed/.test(t)) && /10 minutes/.test(RECEIPTS_UNDONE.tooLate))
    const card = code('src/components/chat/ReceiptCard.tsx')
    check('the card takes its Undo away when the ten minutes end, not at its next re-render', /setTimeout\(\(\) => setUndoExpired\(true\), left\)/.test(card) && /\{undoAvailable && !undoExpired && onUndo && \(/.test(card) && /undoUntil=\{undoWindowEndsAt\(msg\.receipt\.resolvedAt\)\}/.test(chat))
  }

  console.log('\n8. A kept day stays kept, and does not leave a session twice (his report 17 Nov 2026)')
  {
    // (a) The rebuild KEEPS a trained day, and the carry step's week-wide tail must not reach it afterwards.
    const w3 = plan[2]
    const loadedDays = w3.days.filter(d => d.exercises.some(e => e.suggested_load_kg != null))
    const lifted = loadedDays.flatMap(d => d.exercises.map((e, i) => ({ d: d.day, i, e }))).find(x => /Dumbbell/.test(x.e.name) && x.e.suggested_load_kg != null && x.e.suggested_load_kg >= 6 && x.e.suggested_load_kg <= 16)
    const keptName = loadedDays.find(d => d.day !== lifted?.d)?.day ?? ''
    // The kept day is left as the week-wide tail would NOT leave it (a per-set ladder one set longer than its sets,
    // which the tail's reconcile pass resizes), so a tail that reaches it changes it. The earned weight on another day
    // is what makes the tail run at all.
    const earnedKg = lifted ? lifted.e.suggested_load_kg! + 4 : 0
    const fixture = plan.map(w => w.week_number !== 3 ? w : { ...w, days: w.days.map(d => {
      if (d.day === lifted?.d) return { ...d, exercises: d.exercises.map((e, i) => i === lifted.i ? { ...e, suggested_load_kg: earnedKg, suggested_load: `${earnedKg}kg` } : e) }
      if (d.day === keptName) return { ...d, exercises: d.exercises.map(e => e.suggested_load_kg != null ? { ...e, per_set_load: Array.from({ length: (e.sets ?? 3) + 1 }, () => e.suggested_load_kg!) } : e) }
      return d
    }) })
    const keptCtx: PlanEditContext = { ...untrainedPlanContext(cal(SUN)), fromDate: '2026-10-19', isProtected: (w, d) => w === 3 && d === keptName }
    const before = JSON.stringify(fixture[2].days.find(d => d.day === keptName))
    const rebuilt = await silently(() => rebuildAgainstProfile(sam, [], fixture, [3], keptCtx, 'gate:kept'))
    const after = JSON.stringify(rebuilt[2].days.find(d => d.day === keptName))
    check('the fixture keeps a loaded day and carries an earned weight on another', !!lifted && !!keptName && keptName !== lifted.d, { keptName, lifted: lifted?.d })
    check('a kept day comes out of the rebuild exactly as it went in, after the carry step', before === after, { keptName })
    check('...while the rest of the week did change (the rebuild ran)', JSON.stringify(rebuilt[2].days.filter(d => d.day !== keptName)) !== JSON.stringify(fixture[2].days.filter(d => d.day !== keptName)))

    // (b) His week: Tuesday kept (trained Pull & Hinge); the fresh week moved Pull & Hinge to Thursday and put Upper
    // Pull & Core on Tuesday. The kept day must not leave Pull & Hinge twice and Upper Pull & Core gone.
    const day = (name: string, focus: string, cardio?: string) => ({ day: name, focus, exercises: [{ name: `${focus} lift`, sets: 3, reps: '8-10' }], ...(cardio ? { recommendedCardio: { modality: cardio } } : {}) }) as never
    const original = { week_number: 1, days: [day('Tuesday', 'Pull & Hinge'), day('Thursday', 'Squat & Carry'), day('Friday', 'Upper Pull & Core')] } as unknown as MesocycleWeek
    const fresh = { week_number: 1, days: [day('Tuesday', 'Upper Pull & Core'), day('Thursday', 'Pull & Hinge', 'bike'), day('Friday', 'Squat & Carry')] } as unknown as MesocycleWeek
    const may = (d: string) => d !== 'Tuesday'
    const fixed = restoreDisplacedSessions(original, fresh, may)
    const finalFoci = fixed.days.map(d => (may(d.day) ? d.focus : original.days.find(o => o.day === d.day)!.focus))
    check('his week: Thursday gets the session Tuesday displaced', fixed.days.find(d => d.day === 'Thursday')?.focus === 'Upper Pull & Core', fixed.days.map(d => `${d.day}:${d.focus}`))
    check('...so every session is in the week once', new Set(finalFoci).size === 3 && finalFoci.length === 3, finalFoci)
    check('...and Thursday keeps its own cardio', (fixed.days.find(d => d.day === 'Thursday') as { recommendedCardio?: { modality?: string } })?.recommendedCardio?.modality === 'bike')
    const already = { ...fresh, days: [...fresh.days, day('Saturday', 'Upper Pull & Core')] } as unknown as MesocycleWeek
    check('nothing moves when the displaced session is already elsewhere in the week', restoreDisplacedSessions(original, already, may) === already)
    const noKept = restoreDisplacedSessions(original, fresh, () => true)
    check('nothing moves when no day is kept', noKept === fresh)

    // (c) The real rebuild, his card: a class on a training day the week has already trained, so the fresh week moves
    // sessions around a day that is kept. No week may come out holding one session twice.
    const twice: string[] = []
    let cases = 0
    for (const classDay of ['Monday', 'Tuesday', 'Thursday', 'Saturday']) {
      const withClass = { ...sam, concurrent_activities: [{ name: 'Muay Thai', days: [classDay], intensity: 0.8, movement_demands: [] }] } as unknown as UserProfile
      const rebuiltClass = await silently(() => rebuildAgainstProfile(withClass, [], plan, [2], { ...untrainedPlanContext(cal(SUN)), isProtected: (w, d) => w === 2 && d === classDay }, `gate:class:${classDay}`))
      const foci = rebuiltClass[1].days.filter(d => d.exercises.length > 0).map(d => d.focus)
      cases++
      if (new Set(foci).size !== foci.length) twice.push(`${classDay}: ${foci.join(', ')}`)
    }
    check(`a class on a kept training day never leaves one session twice in the week (${cases} days tried)`, twice.length === 0 && cases === 4, twice)

    // (d) His card said "Shrugs 16 kg (was 38)": Thursday's new Shrugs set against Tuesday's, which was kept at 38.
    const shrugs = (kg: number, reps: string) => ({ name: 'Shrugs', sets: 3, reps, suggested_load_kg: kg, suggested_load: `${kg}kg` })
    const wk = (days: unknown[]) => ({ week_number: 1, block_number: 1, days }) as unknown as MesocycleWeek
    const cardBefore = [wk([{ day: 'Tuesday', focus: 'Pull & Hinge', exercises: [shrugs(38, '13-15')] }, { day: 'Thursday', focus: 'Squat & Carry', exercises: [] }])]
    const cardAfter = [wk([{ day: 'Tuesday', focus: 'Pull & Hinge', exercises: [shrugs(38, '13-15')] }, { day: 'Thursday', focus: 'Pull & Hinge', exercises: [shrugs(16, '8-10')] }])]
    const cardStart = resolveRebuildStart(undefined, { liveWeek: 1, today: SUN, planCreatedAt: CREATED, totalWeeks: plan.length })
    const cardLines = 'refusal' in cardStart ? [] : describeRebuild(cardBefore, cardAfter, { start: cardStart, planCreatedAt: CREATED })
    check('his card: a lift kept on its own day is not reported as falling on another', cardLines.length > 0 && !cardLines.some(l => /Shrugs 16 kg \(was 38\)/.test(l)), cardLines)
    const movedAfter = [wk([{ day: 'Tuesday', focus: 'Pull & Hinge', exercises: [] }, { day: 'Thursday', focus: 'Pull & Hinge', exercises: [shrugs(16, '8-10')] }])]
    const movedLines = 'refusal' in cardStart ? [] : describeRebuild(cardBefore, movedAfter, { start: cardStart, planCreatedAt: CREATED })
    check('...but a lift that MOVED to another day at a lower weight still says so', movedLines.some(l => /Shrugs 16 kg \(was 38\)/.test(l)), movedLines)
  }

  console.log(`\n${checks} checks ran.`)
  if (failures > 0) { console.error(`${failures} check(s) failed`); process.exit(1) }
  console.log('All passed.')
}

main().catch(err => { console.error('Crashed:', err); process.exit(1) })
