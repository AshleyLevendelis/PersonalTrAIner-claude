/**
 * test:remove-added-session — HIS LIVE REPORT OF 5 DEC 2026, both halves.
 *
 * 1. A session he ADDED to a rest day (Face Pulls on Saturday) could not be taken off: the exercise ⋮ refused ("the last
 *    exercise on Saturday… take Saturday as a rest day instead"), the chat offered his logged WALK, a how-to question
 *    about removing it carried a YouTube button, and "make today a rest day" marked a PLAN rest day as one he chose.
 *    The lead's ruling: a session he added comes off whole, with Undo, on both surfaces, and the day goes back EXACTLY
 *    as the plan had it. Held by calling the rules: session-edit's removal, the chat's routing, the video rule.
 * 2. Water: "choose your units of measurement but then it be a one-tap add like it was before with the +250ml +500ml".
 *    The chips per unit, the amount said in his unit, the remembered setting.
 *
 * The screens are driven by verify:remove-added-session.
 */
const storeMap = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => storeMap.get(k) ?? null,
    setItem: (k: string, v: string) => { storeMap.set(k, String(v)) },
    removeItem: (k: string) => { storeMap.delete(k) },
    clear: () => { storeMap.clear() },
  },
  configurable: true,
})

import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { generateMesocycle } from '../src/lib/exercise-plan'
import {
  addExerciseToSession, removeExerciseFromSession, removeAddedSession, isAddedSession, removeVerbFor, restoredFromAdded,
  deleteAddedSessionQuestion, ADDED_SESSION_PREFIX,
} from '../src/lib/session-edit'
import { removeRoute } from '../src/lib/remove-route'
import { asksHowOrVideo, formVideoFor } from '../src/lib/exercise-video'
import { quickWaterChips, waterAmountIn } from '../src/lib/water-units'
import { readWaterUnit, writeWaterUnit } from '../src/lib/water-unit-store'
import { getExerciseEntry } from '../src/lib/exercise-db'
import type { UserProfile, MesocycleWeek, WorkoutDay } from '../src/lib/types'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')

let failures = 0
let ran = 0
function check(label: string, ok: boolean, extra?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ''}`) }
}
const silence = <T>(fn: () => T): T => {
  const l = console.log, d = console.debug
  console.log = () => {}; console.debug = () => {}
  try { return fn() } finally { console.log = l; console.debug = d }
}

const PROFILE = {
  age: 30, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate',
  fitness_goal: 'hypertrophy', preferred_time: 'morning', bmr: 1800, tdee: 2500,
  equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding',
  training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'ai_recommendation',
  training_days: [
    { day: 'Monday', available: true }, { day: 'Tuesday', available: true },
    { day: 'Wednesday', available: false }, { day: 'Thursday', available: true },
    { day: 'Friday', available: true }, { day: 'Saturday', available: false }, { day: 'Sunday', available: false },
  ],
  weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive',
  recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
} as unknown as UserProfile

const MESO = silence(() => generateMesocycle(PROFILE))
const WEEK = MESO[0].week_number
const FACE = getExerciseEntry('Face Pulls')!
const ROW = getExerciseEntry('Seated Cable Row') ?? getExerciseEntry('Lat Pulldown')!
const dayIn = (m: MesocycleWeek[], day: string, week = WEEK): WorkoutDay | undefined => m.find(w => w.week_number === week)?.days.find(d => d.day === day)
const strOf = (x: unknown) => JSON.stringify(x)

async function main() {
  // ---------------------------------------------------------------------------
  console.log('\n1. A session he added comes off whole, and the day is back exactly as the plan had it')
  // ---------------------------------------------------------------------------
  // Two rest days of the two kinds: one with a row (a rest row the plan keeps) and one with none at all.
  const week = MESO.find(w => w.week_number === WEEK)!
  const withRow = week.days.find(d => d.exercises.length === 0 && !d.plannedActivity)?.day
  const noRow = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].find(d => !week.days.some(x => x.day === d))
  check('the fixture has a rest day with a row and one without (both cases bind)', !!withRow && !!noRow, { withRow, noRow })
  for (const day of [withRow, noRow]) {
    if (!day) { check(`(${day}) skipped`, false); continue }
    const added = addExerciseToSession({ mesocycle: MESO, profile: PROFILE, weekNumber: WEEK, dayName: day, entry: FACE, load: null, scope: 'today' })
    const grown = dayIn(added.mesocycle, day)
    check(`${day}: the addition is a session he added`, added.changed && isAddedSession(grown) && grown!.focus === `${ADDED_SESSION_PREFIX}Face Pulls`, grown?.focus)
    check(`${day}: the ⋮ on its only exercise says "Delete this session"`, removeVerbFor(grown, 0) === 'Delete this session')
    // The exercise ⋮ route: the last exercise of an added session is NOT refused (it was, 5 Dec 2026).
    const viaExercise = removeExerciseFromSession({ mesocycle: added.mesocycle, profile: PROFILE, weekNumber: WEEK, dayName: day, exIndex: 0, scope: 'today' })
    check(`${day}: removing its last exercise is not refused`, viaExercise.changed && !viaExercise.refusal, viaExercise.refusal)
    check(`${day}: ...and the whole plan is EXACTLY as before the addition`, strOf(viaExercise.mesocycle) === strOf(MESO))
    check(`${day}: ...and the line says it is a plan rest day again`, /back to the rest day your plan had/.test(viaExercise.note ?? ''), viaExercise.note)
    const direct = removeAddedSession({ mesocycle: added.mesocycle, weekNumber: WEEK, dayName: day, scope: 'today' })
    check(`${day}: the day menu's removal gives the same plan`, direct.changed && strOf(direct.mesocycle) === strOf(MESO))
  }

  // Two exercises on an added session: one comes off as an ordinary removal; the session survives, renamed.
  if (withRow) {
    const one = addExerciseToSession({ mesocycle: MESO, profile: PROFILE, weekNumber: WEEK, dayName: withRow, entry: FACE, load: null, scope: 'today' })
    const two = addExerciseToSession({ mesocycle: one.mesocycle, profile: PROFILE, weekNumber: WEEK, dayName: withRow, entry: ROW, load: null, scope: 'today' })
    const d2 = dayIn(two.mesocycle, withRow)!
    check('a second exercise joins the added session (still his)', isAddedSession(d2) && d2.exercises.length === 2)
    check('...the ⋮ on either says "Take out of this session"', removeVerbFor(d2, 0) === 'Take out of this session' && removeVerbFor(d2, 1) === 'Take out of this session')
    const faceAt = d2.exercises.findIndex(e => e.name === 'Face Pulls')
    const less = removeExerciseFromSession({ mesocycle: two.mesocycle, profile: PROFILE, weekNumber: WEEK, dayName: withRow, exIndex: faceAt, scope: 'today' })
    const d1 = dayIn(less.mesocycle, withRow)!
    check('...taking Face Pulls out leaves the session, named for what is left', less.changed && d1.exercises.length === 1 && d1.focus === `${ADDED_SESSION_PREFIX}${d1.exercises[0].name}`, d1.focus)
    const whole = removeAddedSession({ mesocycle: two.mesocycle, weekNumber: WEEK, dayName: withRow, scope: 'today' })
    check('the whole two-exercise session comes off in one step, back to the plan', whole.changed && strOf(whole.mesocycle) === strOf(MESO))
  }

  // Whole block: every later week of the block that holds his addition is put back, and nothing else.
  if (noRow) {
    const blockAdd = addExerciseToSession({ mesocycle: MESO, profile: PROFILE, weekNumber: WEEK, dayName: noRow, entry: FACE, load: null, scope: 'permanent' })
    const blockWeeks = blockAdd.mesocycle.filter(w => isAddedSession(w.days.find(d => d.day === noRow))).length
    check('a whole-block addition reaches more than one week (the case binds)', blockWeeks > 1, blockWeeks)
    const back = removeAddedSession({ mesocycle: blockAdd.mesocycle, weekNumber: WEEK, dayName: noRow, scope: 'permanent' })
    check('...and "Whole block" takes it off every one of them, back to the plan', back.changed && strOf(back.mesocycle) === strOf(MESO))
    const todayOnly = removeAddedSession({ mesocycle: blockAdd.mesocycle, weekNumber: WEEK, dayName: noRow, scope: 'today' })
    check('..."Just today" takes it off this week only', todayOnly.changed && !isAddedSession(dayIn(todayOnly.mesocycle, noRow)) && todayOnly.mesocycle.filter(w => isAddedSession(w.days.find(d => d.day === noRow))).length === blockWeeks - 1)
  }

  // HIS STATE, saved before 5 Dec 2026: a grown row with no record of the day before. It still counts as his, and comes
  // back as a plain plan rest day (no is_scheduled, no warm-up, "Rest").
  const legacy: WorkoutDay = { day: 'Saturday', focus: 'Extra session: Face Pulls', exercises: [{ ...dayIn(MESO, week.days.find(d => d.exercises.length > 0)!.day)!.exercises[0], name: 'Face Pulls' }], is_scheduled: true, warmup: { general: [], mobility: [] } as unknown as WorkoutDay['warmup'], recommendedCardio: { activity: 'Walk' } as unknown as WorkoutDay['recommendedCardio'] }
  check('a row saved before the record existed is still his (its name says so)', isAddedSession(legacy))
  const plain = restoredFromAdded(legacy)
  check('...and comes back a plain plan rest day: no exercises, "Rest", not scheduled, no warm-up', plain.exercises.length === 0 && plain.focus === 'Rest' && plain.is_scheduled === undefined && plain.warmup === undefined, plain)
  check('...keeping what the rest day carried (its optional cardio)', !!plain.recommendedCardio)

  // The PLAN's own session is never taken off this way, and its last exercise is still refused.
  const planDay = week.days.find(d => d.exercises.length > 0)!
  check("a plan session is not one he added", !isAddedSession(planDay))
  check('...the day menu has nothing to remove on it', !removeAddedSession({ mesocycle: MESO, weekNumber: WEEK, dayName: planDay.day, scope: 'today' }).changed)
  const lone = MESO.map(w => w.week_number !== WEEK ? w : { ...w, days: w.days.map(d => d.day === planDay.day ? { ...d, exercises: d.exercises.slice(0, 1) } : d) })
  const refused = removeExerciseFromSession({ mesocycle: lone, profile: PROFILE, weekNumber: WEEK, dayName: planDay.day, exIndex: 0, scope: 'today' })
  check("...and its last exercise is still refused (the plan's session: rest the day instead)", !refused.changed && /last exercise/.test(refused.refusal ?? ''))
  // HIS RULING 5 DEC 2026: "You should be able to delete. Even if it has been logged." Asked once, naming the count.
  check('with sets logged it asks once, naming the count', deleteAddedSessionQuestion('Saturday', 'Face Pulls', 2) === "Delete Saturday's Face Pulls session, 2 sets logged?" && /1 set logged\?$/.test(deleteAddedSessionQuestion('Saturday', 'Face Pulls', 1)))
  const chat0 = strip(read('src/components/ChatAssistant.tsx'))
  const applyBranch = chat0.slice(chat0.indexOf("const whole = isRemove ?"), chat0.indexOf("const whole = isRemove ?") + 1600)
  check("the chat's Apply deletes the logged sets through Session history's delete, before the plan edit", /deleteLoggedSession\(profile\.id, found\.id\)/.test(applyBranch) && applyBranch.indexOf('deleteLoggedSession(') < applyBranch.indexOf('executeExerciseRemove('))
  const undoBranch = chat0.slice(chat0.indexOf("row.kind === 'propose_exercise_add' || row.kind === 'propose_exercise_remove' || row.kind === 'propose_exercise_reorder'"), chat0.indexOf("row.kind === 'propose_session_delete'", chat0.indexOf("row.kind === 'propose_exercise_add' || row.kind === 'propose_exercise_remove' || row.kind === 'propose_exercise_reorder'")))
  check("...and its Undo puts the sets back as well as the session", /restoreLoggedSession\(deletedLogs/.test(undoBranch))

  // ---------------------------------------------------------------------------
  console.log('\n2. The chat: "remove it" goes to the session he added, never to a log he did not name')
  // ---------------------------------------------------------------------------
  const added = { names: ['Face Pulls'], added: true }
  check('"remove the face pull session I just added" → the session (his walk is logged)', removeRoute({ said: 'remove the face pull session I just added', item: 'face pull session', session: added, logged: ['Walk'] }) === 'session')
  check('"I accidentally added it, take it off" → the session he added', removeRoute({ said: 'I accidentally added a session today, take it off', session: added, logged: ['Walk'] }) === 'session')
  check('...the model naming the walk does not pick the walk', removeRoute({ said: 'remove the session I just added', item: 'Walk', session: added, logged: ['Walk'] }) === 'session')
  check('"take the walk off" → the log, because HE named it', removeRoute({ said: 'take the walk off, I logged it by mistake', item: 'Walk', session: added, logged: ['Walk'] }) === 'log')
  check("a log is never picked on the model's word alone", removeRoute({ said: 'remove it', item: 'Walk', session: null, logged: ['Walk'] }) === 'ask')
  check("today's PLAN session named by exercise → the session", removeRoute({ said: 'drop the leg press', item: 'Leg Press', session: { names: ['Leg Press', 'Calf Raises'], added: false }, logged: ['Walk'] }) === 'session')
  check('"session I added" on a plan day (nothing added) is not the session', removeRoute({ said: 'remove the session I added', session: { names: ['Leg Press'], added: false }, logged: [] }) === 'ask')

  // The video button is for a how-to, never for a question about using the app.
  const hisWords = "I accidentally added face pulls to today but I haven't logged it yet. How can I remove it"
  check('"How can I remove it" is not a how-to: no video button', !asksHowOrVideo(hisWords) && formVideoFor(hisWords, 'Face Pulls is the last exercise on Saturday.') === null)
  check('...nor "how do I swap it" or "how can I take it off"', !asksHowOrVideo('how do i swap it') && !asksHowOrVideo('how can I take it off'))
  check('"how do I do face pulls" still gets its video', formVideoFor('how do I do face pulls', '')?.exercise === 'Face Pulls')
  check('...and "how should I set up for a deadlift" is still a how-to', asksHowOrVideo('how should I set up for a deadlift'))
  check('...and asking for a video still wins', asksHowOrVideo('show me a video of how to swap'))

  // The wiring, read as source (the drivers prove it is reached): both remove tools route through removeRoute, and the
  // rest-day request on a day holding his session goes to the removal, never to a chosen rest.
  const chat = strip(read('src/components/ChatAssistant.tsx'))
  const cardioBranch = chat.slice(chat.indexOf("result.proposal.kind === 'propose_cardio_remove' && result.proposal.rawArgs"), chat.indexOf("result.proposal.kind === 'propose_exercise_remove' && result.proposal.rawArgs"))
  check('the cardio-remove tool asks where the request goes first', /removeRouteToday\(/.test(cardioBranch) && cardioBranch.indexOf('removeRouteToday(') < cardioBranch.indexOf('buildCardioRemoveProposal('))
  const exBranch = chat.slice(chat.indexOf("result.proposal.kind === 'propose_exercise_remove' && result.proposal.rawArgs"), chat.indexOf("result.proposal.kind === 'propose_exercise_reorder' && result.proposal.rawArgs"))
  check("the exercise tool's fall-back to a log needs HIS words to name it", /removeRoute\(\{ said: userSaid/.test(exBranch))
  const restBranch = chat.slice(chat.indexOf("result.proposal.kind === 'propose_rest_day' && result.proposal.rawArgs"), chat.indexOf("result.proposal.kind === 'propose_weigh_in'"))
  check('a rest-day request on a day holding his session becomes the removal card', /addedSessionOnDate\(/.test(restBranch) && /addedOn \? null : buildRestDayProposal/.test(restBranch.replace(/\s+/g, ' ')))
  const exec = strip(read('src/lib/pending-action-executor.ts'))
  check('the chat removal clears a rest he declared over his own session', /whole\?\.restChosen\) await setDeliberateRest\(profile\.id, whole\.date, false\)/.test(exec))

  // ---------------------------------------------------------------------------
  console.log('\n3. Water: one tap in the unit he chose')
  // ---------------------------------------------------------------------------
  check('ml: +250 ml and +500 ml, as before 4 Dec', strOf(quickWaterChips('ml')) === strOf([{ label: '+250 ml', ml: 250 }, { label: '+500 ml', ml: 500 }]))
  check('cups: +1 cup, 250 ml', strOf(quickWaterChips('cups')) === strOf([{ label: '+1 cup', ml: 250 }]))
  check('glasses: +1 glass, 250 ml', strOf(quickWaterChips('glasses')) === strOf([{ label: '+1 glass', ml: 250 }]))
  check('fl oz: +8 and +16 UK fl oz (227 and 455 ml)', strOf(quickWaterChips('floz')) === strOf([{ label: '+8 fl oz', ml: 227 }, { label: '+16 fl oz', ml: 455 }]))
  check('an amount is said in his unit with the ml beside it', waterAmountIn(250, 'cups') === '1 cup (250 ml)' && waterAmountIn(500, 'cups') === '2 cups (500 ml)' && waterAmountIn(227, 'floz') === '8 fl oz (227 ml)' && waterAmountIn(250, 'ml') === '250 ml')
  check('...and never stretched: 330 ml in cups is said in ml', waterAmountIn(330, 'cups') === '330 ml' && waterAmountIn(300, 'floz') === '300 ml')
  check('the unit is ml until he chooses', readWaterUnit() === 'ml')
  writeWaterUnit('cups')
  check('...and remembered once chosen', readWaterUnit() === 'cups')
  storeMap.set('fitplan_water_unit_v1', 'pints')
  check('...a value the app does not know reads as ml', readWaterUnit() === 'ml')

  const nut = strip(read('src/components/NutritionDisplay.tsx'))
  const plusWater = nut.slice(nut.lastIndexOf('<button', nut.indexOf('data-water-add')), nut.indexOf('data-water-add'))
  check('"+ Water" opens the one-tap row, not the sheet', plusWater.length > 0 && /setWaterOpen\(/.test(plusWater) && !/setWaterSheetOpen\(/.test(plusWater))
  check('the row draws the chips of his unit and logs at the tap', /quickWaterChips\(waterUnit\)/.test(nut) && /onClick=\{\(\) => handleQuickWater\(c\.ml\)\}/.test(nut))
  check('the sheet is behind "More"', /data-water-more/.test(nut) && /onClick=\{\(\) => setWaterSheetOpen\(true\)\}/.test(nut))
  const waterFn = chat.slice(chat.indexOf('const resolveAndSaveWater'), chat.indexOf('const resolveAndSaveWater') + 1500)
  check("the chat's water reply and receipt say the amount in his unit, never a bare ml", (waterFn.match(/waterAmountIn\(amountMl, readWaterUnit\(\)\)/g) ?? []).length === 2 && !/\$\{amountMl\}ml/.test(waterFn))
  check('the sheet opens on his unit and a change there is the setting', /const \[unit, setUnit\] = useWaterUnit\(\)/.test(strip(read('src/components/nutrition/WaterSheet.tsx'))))
  check('Profile has the setting, under Food', /<SheetRow label="Water" value=\{`In \$\{WATER_UNIT_LABEL\[waterUnit\]\}`\}/.test(strip(read('src/components/ProfileScreen.tsx'))))

  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.error(`${failures} failed`); process.exit(1) }
  console.log('All passed.')
}
main().catch(e => { console.error(e); process.exit(1) })
