// ---------------------------------------------------------------------------
// test:why-cardio — "WHY IS THIS CARDIO IN MY PLAN?" GETS THE APP'S REASON, WHAT IT BUILDS, HIS SPORT AND THE TALK
// TEST (the lead's CSCS ruling, 5 Dec 2026, after "Why is zone 2 aerobic walk in my plan?" got "on your recovery days
// ... pumps blood and nutrients into your muscles to clear fatigue").
//   1. The app's reason, read off REAL generated plans (src/lib/why-cardio.ts), by property, never a fixed day.
//   2. The coach's lines for the question (chat-gemini/why-in-plan-answer.ts): reason, physiology, sport, talk test,
//      no heart-rate number; only on a why question; never for a symptom.
//   3. The wiring: the chat sends every cardio session, the server hands the coach his sports and conditions.
// Whether the coach OBEYS is the exam's (why-cardio-* cases).
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { whyCardioInPlan, cardioKindOf, cardioLabel } from '../src/lib/why-cardio'
import { generateMesocycle, setRandomSource, OPTIONAL_CARDIO_FOCUS } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { isCardioDay } from '../src/lib/cardio-days'
import { isRunDay } from '../src/lib/running'
import type { UserProfile, WorkoutDay } from '../src/lib/types'
import { RUNNERS } from './running-personas'
import { fitnessTrends } from '../src/lib/heart-trends'
import { whyInPlanLines, whyInPlanReply, type WhyEntry } from '../supabase/functions/chat-gemini/why-in-plan-answer.ts'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) } }
const quiet = <T>(f: () => T): T => { const l = console.log, w = console.warn, i = console.info, d = console.debug; console.log = console.warn = console.info = console.debug = () => {}; try { return f() } finally { console.log = l; console.warn = w; console.info = i; console.debug = d } }
const weeks = (p: UserProfile, key: string): WorkoutDay[][] => { setRandomSource(seededRngFromKey(key)); return quiet(() => generateMesocycle(p)).map(w => w.days) }
const plan = (p: UserProfile, key: string): WorkoutDay[] => weeks(p, key).flat()
const HR_NUMBER = /\d\s*%|\bbpm\b|max(imum)? ?hr|max(imum)? heart rate|\b1\d\d\s*-\s*1\d\d\b/i

const base: UserProfile = { ...RUNNERS[1].profile, running_goal: null, cardio_days_per_week: 0, training_experience: 'intermediate', recovery_capacity: 'moderate' } as UserProfile

console.log('\n1. The app\'s reason, off real plans')
{
  // FAT LOSS, three lifting days: the goal's rest-day Zone 2 session.
  const p: UserProfile = { ...base, fitness_goal: 'fat_loss' }
  const days = plan(p, 'why-cardio-fat')
  const rest = days.find(d => d.focus === OPTIONAL_CARDIO_FOCUS && d.recommendedCardio)
  check('a fat-loss plan holds a rest-day cardio session to ask about', !!rest, days.map(d => d.focus))
  const w = rest ? whyCardioInPlan(rest, p)[0] : undefined
  check(`its reason is the goal's conditioning, on a rest day and optional: "${w?.reason}"`, !!w && /fat loss/.test(w.reason ?? '') && /rest day and is optional/.test(w.reason ?? '') && w.specific)
  check(`...it is easy aerobic work, and its name carries no heart-rate figure: "${w?.name}"`, w?.cardio === 'easy' && !!w && !HR_NUMBER.test(w.name) && /Aerobic Base/.test(w.name), w)
  // FIVE LIFTING DAYS ON FAT LOSS: one session goes after the lifting; it never says "rest day" (found by property).
  const h: UserProfile = { ...base, fitness_goal: 'fat_loss', recovery_capacity: 'high', training_days: RUNNERS[0].profile.training_days }
  const hDays = plan(h, 'p')
  const after = hDays.find(d => d.recommendedCardio && !d.recommendedCardio.is_filler && d.recommendedCardio.timing === 'post_session' && d.focus !== OPTIONAL_CARDIO_FOCUS && d.focus !== 'Conditioning & Core')
  const hw = after ? whyCardioInPlan(after, h)[0] : undefined
  check(`a cardio session after the lifting says so and never says rest day: "${hw?.reason}"`, !!hw && /after the lifting/.test(hw.reason ?? '') && !/rest day/.test(hw.reason ?? '') && /fat loss/.test(hw.reason ?? ''), hDays.map(d => [d.focus, d.recommendedCardio?.timing]))
  // CARDIO DAYS HE ASKED FOR.
  const c: UserProfile = { ...base, fitness_goal: 'functional', cardio_days_per_week: 2 }
  const cw = weeks(c, 'why-cardio-days').flatMap(w => w.filter(d => isCardioDay(d)).flatMap(d => whyCardioInPlan(d, c, w)))
  check('a cardio day he asked for says so, with his number', cw.length > 0 && cw.every(x => /One of the 2 cardio days a week you asked for/.test(x.reason ?? '')), cw.slice(0, 2))
  check('...intervals are hard and steady is easy', cw.some(x => x.name === 'Cardio intervals' && x.cardio === 'hard') && cw.some(x => x.name === 'Steady cardio' && x.cardio === 'easy'), cw.map(x => [x.name, x.cardio]))
  // TRUE TO THE WEEK (the lead's review): the plan's own note goes with it; asked for none, only that note; asked for 3
  // and given 2, "the 2 cardio days in your plan", never "the 3 you asked for".
  const cWeek = weeks(c, 'why-cardio-days')[0]
  const cDay = cWeek.find(d => isCardioDay(d))!
  const withNote = whyCardioInPlan(cDay, c, cWeek)[0]
  check('...and carries the plan\'s own note for the session (its dose)', !!cDay?.plannedActivity?.reason && (withNote?.reason ?? '').includes(cDay.plannedActivity!.reason!), withNote)
  for (const none of [0, null]) {
    const z = whyCardioInPlan(cDay, { ...c, cardio_days_per_week: none }, cWeek)[0]
    check(`asked for none (${none}) with cardio days still in the plan: only the plan's own note, never "you asked for"`, !!z && !/asked for|cardio days? in your plan/.test(z.reason ?? '') && z.reason === (cDay.plannedActivity?.reason ?? null), z)
  }
  const held = cWeek.filter(d => isCardioDay(d)).length
  const three = whyCardioInPlan(cDay, { ...c, cardio_days_per_week: 3 }, cWeek)[0]
  check(`asked for 3, the week holds ${held}: "the ${held} cardio days in your plan"`, held === 2 && new RegExp(`One of the ${held} cardio days in your plan`).test(three?.reason ?? '') && !/you asked for/.test(three?.reason ?? ''), three)
  // A RUNNING PLAN.
  const r: UserProfile = { ...RUNNERS[1].profile }
  const runs = plan(r, 'why-cardio-run').filter(d => isRunDay(d)).flatMap(d => whyCardioInPlan(d, r))
  check(`a run on a running plan names the goal: "${runs[0]?.reason}"`, runs.length > 0 && runs.every(x => /running plan/.test(x.reason ?? '')))
  // NO HEART-RATE FIGURE IN ANY PLAN NAME (the lead's second ruling, 5 Dec 2026: the prescription text loses every
  // heart-rate number and zone; an easy session carries the talk test instead). Every goal, with and without a health
  // condition; the detector is proven on the old names, which plans saved before still carry.
  const OLD = ['Zone 2 Aerobic Base (walking, cycling, swimming) — conversational pace, ~60-70% max HR', 'Steady-State Aerobic Base — Zone 2 (120-140 BPM, conversational pace)', 'Easy Cooldown Cardio — HR below 130 BPM']
  const ZONE = /\bzone ?\d/i
  check('the detector catches every old name', OLD.every(x => HR_NUMBER.test(x) || ZONE.test(x)))
  const all = (['fat_loss', 'conditioning', 'hypertrophy', 'functional'] as const).flatMap(g => [false, true].flatMap(sick => plan({ ...base, fitness_goal: g, recovery_capacity: 'high', health_conditions: sick ? ['high_blood_pressure'] : [] } as UserProfile, `why-cardio-${g}-${sick}`)))
  const raw = all.flatMap(d => [d.plannedActivity?.activity, d.recommendedCardio?.activity, d.conditioning_note]).filter((x): x is string => !!x)
  check(`no cardio name or note in a new plan carries a heart-rate number or a zone (${raw.length} read)`, raw.length > 50 && raw.every(x => !HR_NUMBER.test(x) && !ZONE.test(x)), [...new Set(raw.filter(x => HR_NUMBER.test(x) || ZONE.test(x)))].slice(0, 4))
  const easyNames = [...new Set(raw.filter(x => /conversational pace|easy effort/i.test(x)))]
  check(`...an easy one carries the talk test instead (${easyNames.length} names)`, easyNames.length >= 5 && easyNames.every(x => /you can talk in full sentences/.test(x)), easyNames.filter(x => !/talk in full sentences/.test(x)))
  // EVERY NAME THE TABLE CAN PRINT, not only the ones a sample of plans happens to reach (two mutations, a zone in the
  // conditioning goal's after-lifting session and the older beginner's walk, were MISSED by the plans above).
  const src = readFileSync('src/lib/exercise-plan.ts', 'utf8')
  const tableAt = src.indexOf('function conditioningForGoal(')
  const table = [...src.slice(tableAt, tableAt + 4000).matchAll(/activity: '([^']+)', duration: \d+, targetRpe: (\d+)/g), ...src.matchAll(/const walk = \{ activity: '([^']+)', duration: \d+, targetRpe: (\d+)/g)].map(m => ({ name: m[1], rpe: +m[2] }))
  check(`the source table was read (${table.length} names: 15 by goal and the older beginner's walk)`, table.length === 16, table.length)
  check('...none carries a heart-rate number or a zone', table.every(x => !HR_NUMBER.test(x.name) && !ZONE.test(x.name)), table.filter(x => HR_NUMBER.test(x.name) || ZONE.test(x.name)).map(x => x.name))
  const easyTable = table.filter(x => cardioKindOf(x.name, x.rpe) === 'easy' && !/\brounds?\b/i.test(x.name))
  check(`...every easy one (${easyTable.length}) carries the talk test`, easyTable.length >= 10 && easyTable.every(x => /you can talk in full sentences/.test(x.name)), easyTable.filter(x => !/talk in full sentences/.test(x.name)).map(x => x.name))
  const names = all.flatMap(d => whyCardioInPlan(d, { ...base, fitness_goal: 'conditioning' })).map(x => x.name)
  check(`no name sent to the coach carries one (${names.length} sessions)`, names.length > 0 && names.every(n => !HR_NUMBER.test(n) && !ZONE.test(n)), names.filter(n => HR_NUMBER.test(n)))
  check('a mobility filler is not cardio', whyCardioInPlan({ day: 'Monday', focus: 'Push', exercises: [], recommendedCardio: { activity: 'Mobility flow', duration: 10, targetRpe: 2, timing: 'post_session', reason: 'x', is_filler: true } }, base).length === 0)
  check('the label keeps the words and drops a bracket with a number', cardioLabel('Steady-State Aerobic Base — Zone 2 (120-140 BPM, conversational pace)') === 'Steady-State Aerobic Base' && cardioLabel('Incline Walk (~60-70% max HR)') === 'Incline Walk')
  check('the effort decides: 7 or more is hard, 6 or under easy, whatever the name', cardioKindOf('HIIT Metabolic Circuit', 8) === 'hard' && cardioKindOf('Brisk Walk', 4) === 'easy' && cardioKindOf('Light Conditioning Circuit — 5 rounds of 30s work / 45s rest', 5) === 'easy' && cardioKindOf('Bike', 6, { rounds: 6 }) === 'easy')
  check('...with no effort set, rounds or an interval word make it hard', cardioKindOf('Bike', null, { rounds: 6 }) === 'hard' && cardioKindOf('Rowing Intervals') === 'hard' && cardioKindOf('Brisk Walk') === 'easy')
}

console.log('\n2. The coach\'s lines for his question')
const zone2: WhyEntry = { name: 'Easy Aerobic Base (walking, cycling, swimming)', day: 'Sunday', focus: OPTIONAL_CARDIO_FOCUS, reason: 'Your goal is fat loss, so your plan adds conditioning on top of the lifting each week. It sits on a rest day and is optional: skip it and nothing is missed.', specific: true, cardio: 'easy' }
const intervals: WhyEntry = { name: 'Cardio intervals', day: 'Thursday', focus: 'Cardio intervals', reason: 'One of the 2 cardio days a week you asked for.', specific: true, cardio: 'hard' }
const squat: WhyEntry = { name: 'Barbell Squats', day: 'Monday', focus: 'Lower', reason: 'The main lift of the day: the session is built around it, and it moves on week by week.', specific: true, cardio: null }
const HIS = 'Why is zone 2 aerobic walk in my plan?'
{
  const muay = whyInPlanLines(HIS, [squat, zone2, intervals], 'Friday', { sports: ['Muay Thai'] })
  check('his words find the Zone 2 session, and the coach is given its reason', muay.includes(`WHY ${zone2.name.toUpperCase()} IS IN HIS PLAN`) && muay.includes('fat loss'), muay.slice(0, 200))
  check('...what easy aerobic work builds, accurately, and never "nutrients" or "clear fatigue" as its mechanism', /capillaries and mitochondria/.test(muay) && /Never say it pumps blood or nutrients/.test(muay))
  check('...his Muay Thai, tied in as recovering between rounds', /He also does Muay Thai/.test(muay) && /between rounds/.test(muay))
  check('...the talk test, and never a heart-rate number', /talk in full sentences/.test(muay) && /NEVER a heart-rate number/.test(muay))
  check('...at most four short lines', /at most four short lines/.test(muay))
  const none = whyInPlanLines(HIS, [squat, zone2], 'Friday', {})
  check('with no sport on his profile, none is brought in', /no other sport/.test(none) && !/He also does/.test(none))
  const hard = whyInPlanLines('why have I got intervals on thursday', [zone2, intervals], 'Wednesday', {})
  check('intervals: their own reason, what they build, and the talk test for hard work', hard.includes('CARDIO INTERVALS') && /repeat hard efforts/.test(hard) && /a word or two/.test(hard) && !/capillaries/.test(hard), hard.slice(0, 200))
  check('...of two sessions, the one his words name ("zone 2 walk" is not the intervals)', !muay.includes('CARDIO INTERVALS'))
  const sick = whyInPlanLines('why have I got intervals on thursday', [intervals], 'Wednesday', { healthConditions: 'high blood pressure' })
  check('a health condition: effort words, and the hard parts kept under the cap (a short sentence, never all-out), never "a word or two"', /keep to effort words/.test(sick) && /could still say a short sentence, never all-out/.test(sick) && !/a word or two/.test(sick), sick.slice(-400))
  check('not a why question: nothing ("I did my zone 2 walk")', whyInPlanLines('I did my zone 2 walk this morning', [zone2], 'Friday') === '')
  check('a symptom goes to the coach\'s safety reading, not this answer', whyInPlanLines('why is zone 2 walk in my plan, I get chest pain on it', [zone2], 'Friday') === '')
  // SYMPTOMS IN WORDS THE OLD GATE NEVER HAD (the lead's review): tight, out of breath, dizzy, palpitations; and in the
  // turn BEFORE. Each through both paths, and the day block too.
  for (const said of ['why is the zone 2 walk in my plan, my chest gets tight on it', 'why is the zone 2 walk in my plan when I end up out of breath', 'why is the zone 2 walk in my plan, I went dizzy last time', 'why is the zone 2 walk in my plan? I get palpitations']) {
    check(`no explainer: "${said}"`, whyInPlanLines(said, [zone2], 'Friday') === '' && whyInPlanReply(said, [{ ...zone2, reason: null, specific: false }], 'Friday') === null)
  }
  check('...nor when the turn before named one', whyInPlanLines(HIS, [zone2], 'Friday', { previousUserMessage: 'I had palpitations on my walk yesterday' }) === '' && whyInPlanReply(HIS, [{ ...zone2, reason: null, specific: false }], 'Friday', 'my chest felt tight on it') === null)
  check('...a turn before about nothing in particular changes nothing', whyInPlanLines(HIS, [zone2], 'Friday', { previousUserMessage: 'morning!' }).includes('WHY EASY AEROBIC BASE'))
  check('the day block too: asked about a day it is not on, with a symptom, nothing', whyInPlanLines('why is the zone 2 walk in my plan on monday, I get dizzy', [zone2], 'Friday') === '' && /DOES NOT HAVE IT THAT DAY/.test(whyInPlanLines('why is the zone 2 walk in my plan on monday', [zone2], 'Friday')))
  for (const said of ['why is my zone 2 walk so hard', 'why do I feel wrecked after my zone 2 walk']) check(`not a why-it's-there question: "${said}"`, whyInPlanLines(said, [zone2], 'Friday') === '')
  check('an old saved plan\'s name ("Zone 2 Aerobic Base") is still found by his words', whyInPlanLines(HIS, [{ ...zone2, name: 'Zone 2 Aerobic Base (walking, cycling, swimming)' }], 'Friday').includes('WHY ZONE 2 AEROBIC BASE'))
  check('an exercise he names still wins over a cardio word', /WHY BARBELL SQUATS IS IN HIS PLAN/.test(whyInPlanLines('why are barbell squats in my plan before my walk', [squat, zone2], 'Friday')))
  // A LIFT IS NEVER READ AS CARDIO (the lead's review): a lift of the week named loosely, or a strength word beside the
  // cardio word, is not the rowing intervals or the walk.
  const rowing: WhyEntry = { name: 'Rowing Intervals', day: 'Tuesday', focus: 'Pull', reason: 'Your goal is fat loss.', specific: true, cardio: 'hard' }
  const walk: WhyEntry = { name: 'Brisk Walk or Light Cycling', day: 'Sunday', focus: OPTIONAL_CARDIO_FOCUS, reason: 'Your goal is fat loss.', specific: true, cardio: 'easy' }
  const satWalk: WhyEntry = { ...walk, name: 'Easy walk', day: 'Saturday' }
  const cableRow: WhyEntry = { name: 'Seated Cable Row', day: 'Tuesday', focus: 'Pull', reason: null, specific: false, cardio: null }
  const farmers: WhyEntry = { name: "Farmer's Walk", day: 'Thursday', focus: 'Legs', reason: null, specific: false, cardio: null }
  check('"cable row" is the Seated Cable Row, not the rowing intervals', !/ROWING INTERVALS/.test(whyInPlanLines('why is the cable row in my plan', [cableRow, rowing], 'Monday')))
  check('...even with no cable row in the week', !/ROWING INTERVALS/.test(whyInPlanLines('why is the cable row in my plan', [rowing], 'Monday')))
  check('"dumbbell walking lunge" is not the walk', !/BRISK WALK/.test(whyInPlanLines('why is the dumbbell walking lunge in my plan', [walk], 'Monday')))
  check('"farmers walk" is the Farmer\'s Walk, not the walk', !/BRISK WALK/.test(whyInPlanLines('why are farmers walks in my plan', [farmers, walk], 'Monday')) && !/BRISK WALK/.test(whyInPlanLines('why are farmers walks in my plan', [walk], 'Monday')))
  check('...while "the walk" alone, with that lift in the week, is still the walk', /BRISK WALK/.test(whyInPlanLines('why is the brisk walk in my plan', [farmers, walk], 'Monday')))
  const tie = whyInPlanReply('why is the walk in my plan', [satWalk, walk], 'Monday') ?? ''
  check(`two walks his words fit equally: the app asks which ("${tie.split('\n')[0]}")`, /Which one do you mean/.test(tie) && /Saturday's Easy walk/.test(tie) && /Sunday's Brisk Walk or Light Cycling/.test(tie) && whyInPlanLines('why is the walk in my plan', [satWalk, walk], 'Monday') === '')
  check('...and naming the day settles it', /WHY BRISK WALK OR LIGHT CYCLING/.test(whyInPlanLines('why is the walk on sunday in my plan', [satWalk, walk], 'Monday')) && whyInPlanReply('why is the walk on sunday in my plan', [satWalk, walk], 'Monday') === null)
  check('"cycle" finds the cycling session', /WHY BRISK WALK OR LIGHT CYCLING/.test(whyInPlanLines('why is the cycle in my plan', [walk, rowing], 'Monday')))
  check('a cardio session with no reason: the app says it can\'t see why and offers the swap', /I can't see why the app put Steady cardio/.test(whyInPlanReply('why is steady cardio in my plan', [{ ...zone2, name: 'Steady cardio', reason: null, specific: false }], 'Friday') ?? ''))
  check('...and a reason the coach may give is not answered by the app', whyInPlanReply(HIS, [zone2], 'Friday') === null)
}

console.log('\n2b. A renamed session keeps one heart-rate trend')
{
  const row = (date: string, activity_name: string, hr: number) => ({ date, activity_name, duration_minutes: 15, intensity_rpe: 5, avg_heart_rate: hr })
  const quick = fitnessTrends([row('2026-11-01', 'Zone 2 Cardio', 152), row('2026-11-05', 'Zone 2 Cardio', 150), row('2026-11-26', 'Aerobic Base Cardio', 141), row('2026-11-30', 'Aerobic Base Cardio', 140)])
  check('the quick pick: "Zone 2 Cardio" then "Aerobic Base Cardio" is one trend', quick.length === 1 && quick[0].from === 151 && quick[0].to === 141, quick)
  const old = 'Zone 2 Aerobic Base (walking, cycling, swimming) — conversational pace, ~60-70% max HR'
  const now = 'Easy Aerobic Base (walking, cycling, swimming) — conversational pace: you can talk in full sentences'
  const planned = fitnessTrends([row('2026-11-01', old, 150), row('2026-11-05', old, 150), row('2026-11-26', now, 142), row('2026-11-30', now, 142)])
  check('the plan\'s old and new names: one trend', planned.length === 1 && planned[0].from - planned[0].to === 8, planned)
}

console.log('\n3. The wiring')
{
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  check('the chat sends every day\'s cardio with its reason', /whyCardioInPlan\(d, who, liveWeekDays\)/.test(chat) && /whyConditioningExercise\(e, d, who\)/.test(chat))
  const fn = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
  check('the server hands the coach his sports and his conditions with the question', /whyInPlanLines\(message, context\.why_in_plan, typeof context\.day_of_week === 'string' \? context\.day_of_week : null, \{ sports: Array\.isArray\(context\.concurrent_activities\)[^\n]*healthConditions: typeof context\.health_conditions === 'string' \? context\.health_conditions : null, previousUserMessage[,} ]/.test(fn)
    && /whyInPlanReply\(message, context\.why_in_plan, [^\n]*, previousUserMessage\)/.test(fn))
  check('...and the standing rule for cardio is in the prompt', /THE SAME FOR A CARDIO OR CONDITIONING SESSION/.test(fn) && /talk test/.test(fn))
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('The cardio has its reason.')
