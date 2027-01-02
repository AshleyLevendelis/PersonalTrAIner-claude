// ---------------------------------------------------------------------------
// THE BODY LOOK (his pick 1 Jan 2027, "Build the body look"; docs/plans/phone-body-look.md).
//   1. The figure shows what the session works, over generated plans: a push day its chest and shoulders, a leg day its
//      legs, a pull day its back, a rest day nothing.
//   2. Warm-up drills never light it; sets decide, not the number of exercises; a first muscle counts double an assist.
//   3. The bar drawn is the plate calculator's own sum, and a weight the plates cannot make draws no bar.
//   4. Every theme draws the figure from its own tokens: nothing in the block is a fixed theme colour.
//   5. Both bodies hold every muscle the map can light.
// What is on screen is verify:body-look's.
// ---------------------------------------------------------------------------
import { readFileSync, readdirSync } from 'node:fs'
import { spacedPath, watchBodyText, WATCH_BODY } from './gen-watch-body'
import { watchTodayPayload } from '../src/lib/watch-session'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { drawnBarKg } from '../src/lib/load-prescription'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { sessionFigure } from '../src/lib/session-muscles'
import { eachSideWords } from '../src/components/LoadedBar'
import { SHAPES_ON } from '../src/lib/muscle-map'
import { BODY_SHAPES } from '../src/lib/body-paths'
import { FEMALE_BODY_SHAPES } from '../src/lib/body-paths-female'
import { buildProfile, comboKey, generateAllCombinations } from './quality-grid'

let ran = 0, failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 600)}` : ''}`) }
}
const quiet = <T,>(fn: () => T): T => {
  const d = console.debug, w = console.warn, l = console.log
  console.debug = console.warn = console.log = () => {}
  try { return fn() } finally { console.debug = d; console.warn = w; console.log = l }
}

console.log('1. The figure shows what the session works')
const grid = generateAllCombinations().filter(c => c.injuries.length === 0 && c.recovery !== 'low')
const combos = grid.filter((_, i) => i % 23 === 0).slice(0, 24)
type Day = { focus: string; names: string; fig: ReturnType<typeof sessionFigure> }
const days: Day[] = []
for (const c of combos) {
  const meso = quiet(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateMesocycle(buildProfile(c)) } finally { resetRandomSource() } })
  for (const d of meso[4].days) if (d.exercises.length > 0)
    days.push({ focus: d.focus ?? '', names: d.exercises.map(e => `${e.name}x${e.sets}`).join(', '), fig: sessionFigure(d.exercises) })
}
const has = (d: Day, ...slugs: string[]) => slugs.some(x => (d.fig.lit.front as Record<string, string>)[x] === 'primary' || (d.fig.lit.back as Record<string, string>)[x] === 'primary')
if (process.env.SHOW) for (const d of days) console.log(d.focus.padEnd(26), d.fig.region, d.fig.view, JSON.stringify(Object.keys(d.fig.lit[d.fig.view]).filter(k => (d.fig.lit[d.fig.view] as Record<string, string>)[k] === 'primary')))
const PUSH = /push|chest|press/i, LEG = /squat|leg|hinge|lower|glute/i, PULL = /pull|back|row/i, FULL = /full|&.*(push|pull|core)|upper/i
const only = (want: RegExp, ...not: RegExp[]) => days.filter(d => want.test(d.focus) && !not.some(n => n.test(d.focus)))
const push = only(PUSH, LEG, PULL, /full|upper/i), leg = only(LEG, PUSH, PULL, /full/i), pull = only(PULL, PUSH, LEG, /full|upper/i)
check('and nearly every push day lights the chest itself', push.filter(d => has(d, 'chest')).length >= push.length * .9)
check(`the plans hold days of each kind (${push.length} push, ${leg.length} leg, ${pull.length} pull)`, push.length >= 5 && leg.length >= 5 && pull.length >= 5)
const miss = (set: Day[], ok: (d: Day) => boolean) => set.filter(d => !ok(d)).map(d => `${d.focus}: ${d.names}`)
let bad = miss(push, d => d.fig.region === 'upper' && d.fig.view === 'front' && has(d, 'chest', 'triceps'))
check('a push day shows the front, its chest lit (its triceps where the presses are close-grip)', bad.length === 0, bad)
bad = miss(leg, d => d.fig.region === 'lower' && has(d, 'quadriceps', 'gluteal', 'hamstring'))
check('a leg day shows the legs, lit', bad.length === 0, bad)
bad = miss(pull, d => d.fig.region === 'upper' && d.fig.view === 'back' && has(d, 'upper-back'))
check('a pull day shows the back, lit', bad.length === 0, bad)
check('every training day lights something', days.every(d => !d.fig.resting), days.filter(d => d.fig.resting).map(d => d.names))
for (const [label, ex] of [['no session', null], ['an empty day', []], ['rows with no sets', [{ name: 'Barbell Squats', sets: 0 }]], ['a name the app does not know', [{ name: 'Nope', sets: 3 }]]] as const)
  check(`${label} is drawn resting, nothing lit`, sessionFigure(ex).resting && Object.keys(sessionFigure(ex).lit.front).length === 0)

console.log('2. What decides it')
const squatOnly = sessionFigure([{ name: 'Barbell Squats', sets: 3 }])
const withPrep = sessionFigure([{ name: 'Barbell Squats', sets: 3 }, { name: 'Band Face Pulls', sets: 9, tier: 'Movement Prep' }])
check('a warm-up drill lights nothing of its own', JSON.stringify(squatOnly) === JSON.stringify(withPrep), withPrep)
const manyCurls = sessionFigure([{ name: 'Barbell Squats', sets: 9 }, { name: 'Barbell Curls', sets: 1 }, { name: 'Hammer Curls', sets: 1 }])
check('sets decide, not how many exercises', manyCurls.region === 'lower', manyCurls)

check('a muscle a squat only helps is dim, never lit', squatOnly.lit.front.quadriceps === 'primary' && squatOnly.lit.front.abs === 'secondary', squatOnly)

console.log('3. The bar is the calculator\'s own sum')
check('82.5 kg on a 20 kg bar', eachSideWords(82.5, 20) === 'Each side: 25, 5, 1.25', eachSideWords(82.5, 20))
check('an empty bar says so', eachSideWords(20, 20) === 'Just the bar')
check('a weight the plates cannot make draws none', eachSideWords(83, 20) === null, eachSideWords(83, 20))
check('a weight under the bar draws none', eachSideWords(15, 20) === null)

console.log('4. Every theme draws its own')
const css = readFileSync('src/index.css', 'utf8')
const block = css.slice(css.indexOf('THE BODY LOOK')).replace(/\/\*[\s\S]*?\*\//g, '')
const tokens = [...block.matchAll(/--(body|panel|key)[\w-]*:\s*([^;]+);/g)].map(m => m[0])
check(`the figure and panels read the theme's own colours (${tokens.length})`, tokens.length >= 20 && tokens.every(t => /var\(--/.test(t)), tokens.filter(t => !/var\(--/.test(t)))

console.log('5. Both bodies hold every muscle the map lights')
for (const [who, shapes] of [['his', BODY_SHAPES], ['hers', FEMALE_BODY_SHAPES]] as const) for (const v of ['front', 'back'] as const) {
  const drawn = new Set(shapes[v].map(s => s[0] as string))
  const NOT_MUSCLE = ['head', 'hair', 'hands', 'feet', 'ankles', 'knees']
  const gone = [...SHAPES_ON[v]].filter(s => !drawn.has(s) && !NOT_MUSCLE.includes(s))
  check(`${who}, ${v}`, gone.length === 0, gone)
}

console.log('6. The watch is the same body (1 Jan 2027, "make the watch ui match the phone")')
for (const sex of ['male', 'female'] as const) {
  const text = watchBodyText(sex)
  check(`${sex}: the watch's drawing is the phone's own`, readFileSync(WATCH_BODY(sex), 'utf8') === text, 'run npx tsx scripts/gen-watch-body.ts')
  const drawn = new Set(text.split('\n').map(l => l.split('|').slice(0, 2).join('|')))
  check(`${sex}: every muscle the phone lights is on it`, (['front', 'back'] as const).every(v => SHAPES_ON[v].size > 0 && [...SHAPES_ON[v]].every(x => drawn.has(`${v}|${x}`) || ['head', 'hair', 'hands', 'feet', 'ankles', 'knees'].includes(x))))
}
check('a curve\'s two flags are spaced out for Android, and nothing else moves', spacedPath('M1 2a.84.83 51.1 01-.9-.1z') === 'M1 2a.84 .83 51.1 0 1 -.9 -.1z', spacedPath('M1 2a.84.83 51.1 01-.9-.1z'))
const wRow = (name: string, load: string, sets = 3) => ({ id: name, name, sets, reps: '8', suggestedLoad: load, restSeconds: 90, done: 0 })
const note = (rows: ReturnType<typeof wRow>[], more = {}) => JSON.parse(watchTodayPayload({ date: '2027-01-01', title: 'x', estimatedMax: null, rows, ...more }) ?? '{}')
const pushRows = [wRow('Barbell Bench Press', '~80kg'), wRow('Dumbbell Lateral Raises', '~8kg per hand'), wRow('Push-Ups', 'BW')]
const legRows = [wRow('Barbell Squats', '~100kg')]
const homeFigure = sessionFigure(pushRows.map(r => ({ name: r.name, sets: r.sets })))
const wNote = note(pushRows, { sex: 'female', days: [{ date: '2027-01-02', title: 'Legs', rows: legRows }] })
check('the watch is told exactly what Home lights, and whose body', wNote.figure?.sex === 'female' && wNote.figure.view === homeFigure.view && wNote.figure.region === homeFigure.region && wNote.figure.lit.includes('chest') && Object.entries(homeFigure.lit[homeFigure.view]).every(([m, k]) => (k === 'primary' ? wNote.figure.lit : wNote.figure.dim).includes(m)), wNote.figure)
check('a day ahead carries its own figure', wNote.days?.[0]?.figure?.region === 'lower' && wNote.days[0].figure.lit.includes('quadriceps'), wNote.days?.[0]?.figure)
check('nothing to lift, no figure', note([], { cardio: { name: 'Easy walk', minutes: 30, effort: 'Easy' } }).figure === undefined)
check('a bar is named for a lift on one, never per hand or body weight', wNote.exercises[0].bar === 20 && !('bar' in wNote.exercises[1]) && !('bar' in wNote.exercises[2]), wNote.exercises)

const bars = (names: string[]) => names.map(n => drawnBarKg(getExerciseEntry(n)))
check('a barbell and an EZ bar are drawn, each at its own weight', JSON.stringify(bars(['Barbell Bench Press', 'Deadlifts', 'Barbell Squats', 'Preacher Curl (EZ bar)'])) === '[20,20,20,10]', bars(['Barbell Bench Press', 'Deadlifts', 'Barbell Squats', 'Preacher Curl (EZ bar)']))
const notBars = ['Chest Press Machine', 'Leg Press', 'Dumbbell Pullover', 'Goblet Squats', 'Smith Machine Squat', 'Trap Bar Deadlift', 'Landmine Press', 'T-Bar Rows', 'Dips (chest-focused)']
check('a machine, a dumbbell, one end of a bar or a belt is never drawn as a barbell', notBars.every(n => drawnBarKg(getExerciseEntry(n)) === null), bars(notBars))
check('...and the lifts named here exist', notBars.slice(0, 8).every(n => !!getExerciseEntry(n)), notBars.filter(n => !getExerciseEntry(n)))
check('a bar lift in the other unit (Romanian deadlifts with dumbbells) sends none', !('bar' in note([wRow('Romanian Deadlifts', '~30kg per hand')]).exercises[0]))
check('the phone\'s plate card asks the same rule', /drawnBarKg\(entry\) !== PLATE_CARD_BAR_KG/.test(readFileSync('src/lib/tools-card.ts', 'utf8')))

// ---------------------------------------------------------------------------
console.log('\n7. Nutrition, the chat and Tools (2 Jan 2027)')
// ---------------------------------------------------------------------------
const { liftForReply } = await import('../src/lib/reply-lift')
const WHY = 'Romanian deadlifts load the hamstrings at their longest, so the day after you will feel them most. It eases in a day or two.'
const turn = (asked: string, reply: string, extra: object = {}) => liftForReply([{ role: 'user', content: asked }, { role: 'assistant', content: reply, ...extra }], 1)
check('an answer about one lift carries it', turn('why are my hamstrings so sore?', WHY) === 'Romanian Deadlifts', turn('why are my hamstrings so sore?', WHY))
check('...and keeps it when the answer itself says "sore"', turn('Why are my hamstrings so sore today?', `That is normal. ${WHY} Next time will be less sore.`) === 'Romanian Deadlifts')
check('...never when the answer talks of pain', turn('why that one?', `${WHY} Leave it if the pain comes back.`) === null)
check('a longer name is not also the shorter one inside it', turn('what does it work?', WHY) === 'Romanian Deadlifts')
check('two lifts, no picture', turn('what should I do today?', `${WHY} Then bench press for your chest.`) === null)
check('no lift, a short line or a message he did not ask for, no picture',
  turn('hi', 'Your week is going well and there is nothing in it that I would change right now.') === null
  && turn('ok?', 'Romanian deadlifts it is.') === null && turn('why?', WHY, { reminder: {} }) === null
  && liftForReply([{ role: 'assistant', content: WHY }], 0) === null)
for (const [asked, reply] of [
  ['my knee hurts when I squat', 'Romanian deadlifts ask much less of the knee, so they are a kinder choice today than anything that bends it deeply.'],
  ['my lower back is sore', WHY], ['I felt dizzy after that set', WHY], ['why does it pull there?', `${WHY} If it gets sharper, see a physio.`],
]) check(`pain, a symptom or being sent to somebody never lights a muscle: "${asked}"`, turn(asked, reply) === null, turn(asked, reply))
const LEAVE = 'I would leave Romanian deadlifts out for a few days and come back to them when it has settled, a little lighter.'
const talk = (...said: string[]) => liftForReply(said.map((content, i) => ({ role: i % 2 ? 'assistant' : 'user', content })), said.length - 1)
check('...nor the answer to "how long has it been there?"', talk('My back hurts', 'How long has it been there?', 'About a week, on the left side', LEAVE) === null)
check('...nor a condition, nor a health professional', talk('I have a slipped disc, can I deadlift?', LEAVE) === null && talk('can I?', `${WHY} Ask a qualified health professional first.`) === null && talk('I have high blood pressure, what then?', WHY) === null)
check('...and an ordinary talk before it changes nothing', talk('how was my week?', 'Good: three sessions of four.', 'what does it work?', WHY) === 'Romanian Deadlifts')
check('a move that lights nothing has no picture, never an unlit one', turn('what is it for?', 'Kettlebell swings are there for your hips and your engine, short and quick, and they end the session well.') === null)
const chatSrc = readFileSync('src/components/ChatAssistant.tsx', 'utf8')
check('the chat draws it in the bubble, and only from that rule', (chatSrc.match(/place="reply"/g) ?? []).length === 1 && /\{replyLift\(i\) && <BodyStage place="reply"/.test(chatSrc))
const toolsSrc = readFileSync('src/components/ToolsTab.tsx', 'utf8')
check('Tools shows both sides of the last seven days, and says so, or that there is nothing', /h\.date > addDays\(todayDate, -7\) && h\.date <= todayDate/.test(toolsSrc) && /side="back"/.test(toolsSrc) && /side="front"/.test(toolsSrc) && /'Trained in the last 7 days' : history \? 'Nothing lifted in 7 days'/.test(toolsSrc))
check('...a history that could not be read is never "nothing lifted"', /useState<[^\n]*\| null>\(null\)/.test(toolsSrc.split('\n').find(l => /\[history, setHistory\]/.test(l)) ?? ''))
check('...and after a red flag no reply has a figure until the quiet ends', /getTime\(\) < redFlagNow\.until \? null : liftForReply/.test(chatSrc))
check('a timer tile shows what its Start would run, never a made-up length', /COUNTDOWN_OPENS_AT_MIN \* 60_000/.test(toolsSrc) && /COUNTDOWN_OPENS_AT_MIN/.test(readFileSync('src/components/timers/TimersPanel.tsx', 'utf8')))
const barsSrc = readFileSync('src/components/nutrition/NutritionRings.tsx', 'utf8')
check('a ring\'s number is said beside the circle, never drawn on it', /data-bar-value/.test(barsSrc) && !/<text\b/.test(barsSrc) && barsSrc.indexOf('data-bar-value') > barsSrc.indexOf('</svg>'))
check('a page\'s light is on the app\'s ground, never a stack of the page\'s own (a sheet opened in one is trapped under the tab bar)',
  ['ToolsTab.tsx', 'NutritionDisplay.tsx'].every(f => { const t = readFileSync(`src/components/${f}`, 'utf8'); return /data-page-light/.test(t) && !/\bisolate\b/.test(t) }) && /data-app-shell>/.test(readFileSync('src/App.tsx', 'utf8')))
// SETUP AND PROFILE (2 Jan 2027, his "now do profile and setup").
const { PAIR_FRONT, PAIR_BACK } = await import('../src/components/BodyPair')
const { sessionFigure: figureOf } = await import('../src/lib/session-muscles')
check('the welcome screen\'s two people are lit by lifts the app holds, front and back',
  ([[PAIR_FRONT, 'front'], [PAIR_BACK, 'back']] as const).every(([lifts, side]) => lifts.every(l => !figureOf([l]).resting) && Object.values(figureOf([...lifts]).lit[side]).filter(v => v === 'primary').length >= 3))
const src = (f: string) => readFileSync(`src/components/${f}`, 'utf8')
check('...on the welcome screen and while the plan is built', /<BodyPair \/>/.test(src('WelcomeScreen.tsx')) && /<BodyPair building \/>/.test(readFileSync('src/App.tsx', 'utf8')))
check('no figure stands beside a setup question: the injuries and health ones among them', ['ConversationalOnboarding', 'SlotChipsCard', 'SlotNumericCard', 'HealthScreenCard', 'OptionRow', 'UnderAgeScreen'].every(f => !/Body(?:Stage|Pair)/.test(src(`onboarding/${f}.tsx`))))
const profileSrc = src('ProfileScreen.tsx')
check('Profile\'s figure is lit by this week\'s plan, once, beside the name', /const weekLifts = \(exercisePlan \?\? \[\]\)\.flatMap/.test(profileSrc) && (profileSrc.match(/<BodyStage place="profile"[^>]*exercises=\{weekLifts\}/g) ?? []).length === 1 && (profileSrc.match(/<BodyStage/g) ?? []).length === 1)
check('a long name on Profile is sized by its longest word, and a long choice is never cut', /100cqw \/ \$\{\(Math\.max/.test(profileSrc) && /\[data-slot="select-value"\] \{ -webkit-line-clamp: none/.test(readFileSync('src/index.css', 'utf8')))
check('no pictures on Profile\'s choices', !/\{o\.icon\}/.test(profileSrc))
check('quiet words are lifted on setup and Profile too, which stand outside the app\'s shell', /\[data-app-shell\], \[data-profile-page\], \.ob-canvas \{ --muted-foreground: var\(--quiet-ink\)/.test(readFileSync('src/index.css', 'utf8')))
const shouted = ['NutritionDisplay.tsx', 'nutrition/NutritionWeek.tsx', 'nutrition/MealDayStrip.tsx', 'MealPlan.tsx', 'ToolsTab.tsx', 'PlateCard.tsx', 'ChatAssistant.tsx', 'ProfileScreen.tsx', 'AppearanceSection.tsx', 'WelcomeScreen.tsx', 'onboarding/ConversationalOnboarding.tsx'].filter(f => /\buppercase\b/.test(readFileSync(`src/components/${f}`, 'utf8')))
check('no label is in capitals on these screens', shouted.length === 0, shouted)

const { createElement } = await import('react')
const { renderToStaticMarkup } = await import('react-dom/server')
// HIS OLD SET ROWS IN THE NEW LOOK, NUMBERED PLATES, THE CALCULATOR UNDER THE TIMERS (his comments on the design, 2 Jan 2027).
const { LoadedBar } = await import('../src/components/LoadedBar')
const barOf = (kg: number) => renderToStaticMarkup(createElement(LoadedBar, { kg, barKg: 20 }))
const numbersOn = (kg: number) => [...barOf(kg).matchAll(/<text[^>]*>([\d.]+)<\/text>/g)].map(m => Number(m[1]))
check('every plate drawn says its own weight, at both ends, and they make the number', numbersOn(82.5).join() === '25,25,5,5,1.25,1.25' && [60, 82.5, 142.5, 297.5].every(kg => numbersOn(kg).reduce((s, n) => s + n, 20) === kg), numbersOn(82.5))
const rectsOf = (kg: number) => [...barOf(kg).matchAll(/<rect data-plate="[\d.]+" x="([\d.]+)" y="[-\d.]+" width="([\d.]+)"/g)].map(m => [Number(m[1]), Number(m[1]) + Number(m[2])]).sort((a, b) => a[0] - b[0])
check('...and the heaviest bar\'s plates stay on it, none over another', [82.5, 297.5].every(kg => { const r = rectsOf(kg); return r.length >= 6 && r[0][0] >= 0 && r[r.length - 1][1] <= 320 && r.every((x, i) => i === 0 || x[0] >= r[i - 1][1]) }), rectsOf(297.5).slice(0, 3))
const gridSrc = src('exercise/SetGrid.tsx')
check('the set he is on is a row among its rows: no second big panel, and no bar on the card', !/SetStepper|LoadedBar/.test(gridSrc) && /data-row-state=\{onCard \? \(.{0,60}isSaved \? 'done' : isActive \? 'now' : 'next'\) : undefined\}/.test(gridSrc))
check('a set the server refused, or changed since it was logged, never reads as done', /didNotSave \? 'failed' : edited \? 'edited' : isSaved \? 'done'/.test(gridSrc) && /\[data-row-state="failed"\] \.set-tick, \[data-row-state="edited"\] \.set-tick \{/.test(readFileSync('src/index.css', 'utf8')))
check('on Tools the plate calculator stands under the timers', toolsSrc.indexOf('data-timers-card') > 0 && toolsSrc.indexOf('<PlateCard') > toolsSrc.indexOf('data-timers-card') && toolsSrc.indexOf('<PlateCard') < toolsSrc.indexOf('data-tools-plan') && !/order-[23]/.test(toolsSrc))

// THE REVIEW'S EIGHT (his "fix all eight", 2 Jan 2027).
const files = (readdirSync('src/components', { recursive: true }) as string[]).filter(f => f.endsWith('.tsx') && !/^ui\/|DevTest|Round(Field|Card)\.tsx$/.test(f))
const smallIn = (t: string) => [...t.matchAll(/text-\[0\.(\d+)rem\]|text-\[(\d+(?:\.\d+)?)px\]|fontSize: '0\.(\d+)rem'/g)].filter(m => (m[2] ? Number(m[2]) < 12 : Number(`0.${m[1] ?? m[3]}`) < 0.75)).map(m => m[0])
const capsIn = (t: string) => t.split('\n').filter(l => /['"\x60 ]uppercase\b(?! ?\w* ?(micro|tier))/.test(l) && /class|['\x60]text-/.test(l) && !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l)).map(l => l.trim().slice(0, 60))
check('the two detectors see what they look for', smallIn('text-[0.625rem]').length === 1 && smallIn('text-[0.75rem]').length === 0 && capsIn('<p className="x uppercase y">').length === 1)
check('the days of the program are not typed in capitals either', !/: '(MON|TUE|WED|THU|FRI|SAT|SUN)'/.test(files.map(src).join('\n')))
const small = files.flatMap(f => smallIn(src(f)).map(x => `${f}: ${x}`)), caps = files.flatMap(f => capsIn(src(f)).map(x => `${f}: ${x}`))
check('no words under 12px on any screen', files.length > 100 && small.length === 0, small.slice(0, 5))
check('no label in capitals, the round timer\'s big words aside', caps.length === 0, caps.slice(0, 5))
const { firstSentence } = await import('../src/components/exercise/WeekContextRow')
check('the week\'s note shows its first whole sentence, never cut: "2.5 kg" is not an end, and no full stop is the whole note', firstSentence('Add 2.5 kg a set. Then rest.') === 'Add 2.5 kg a set.' && firstSentence('Keep it easy') === 'Keep it easy')
check('the Trainer speaks once before a session starts, and always about the sets once it has', /const offerSpeaks = trainerOffering && status === 'idle'/.test(src('exercise/TodayPanel.tsx')) && /\{coachLine && !offerSpeaks && \(/.test(src('exercise/TodayPanel.tsx')))
const mealPlanSrc = src('MealPlan.tsx')
check('a gap the resize offer does not name (protein short, calories fine) is still said on the total', /const gapSaid = offered && \/\\bkcal \(under\|over\)\\b\/\.test\(deltaLabel\)/.test(mealPlanSrc) && /\{!gapSaid && <span data-testid="day-verdict"/.test(mealPlanSrc) && !/!offered &&/.test(mealPlanSrc))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
