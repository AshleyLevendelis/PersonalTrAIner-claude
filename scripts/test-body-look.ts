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
import { readFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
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

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
