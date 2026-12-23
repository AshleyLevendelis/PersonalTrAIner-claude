// ---------------------------------------------------------------------------
// THE ONE THING THE COACH SAYS FIRST — and the ways an opener goes wrong.
//
// coach-opener.ts picks the first bubble of a fresh conversation from real
// state (see its header). Built from Ashley's "build it with your
// recommendations" after a generic chat blueprint was reviewed against this
// codebase. The failure modes an opener has are specific, so the checks are:
//
//   (which message to send is coach-decide.ts, held by test:coach-decide since 22 Dec 2026)
//   §5  the model-side check-in ranks a missed yesterday where it belongs
//   §8  the third reason added 6 Sep 2026 — a coach reply nobody has read
//       yet (chat-unread.ts) — and the seen set that keeps three independent
//       reasons from hiding each other
//   §9  ...and what the button DOES about it: a ring and a pulse that both
//       vanish at glow Off and stop under reduced motion
//
// Pure functions where possible; source reads for the wiring, same split as
// test-session-feel.ts.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { missedYesterdayFrom, movementList, sessionMovements, emptyChatGreeting } from '../src/lib/coach-opener'
import { pickAccountabilityCheckIn, type AccountabilityInput } from '../src/lib/accountability'
import type { ChatMessage } from '../src/lib/types'
import { attentionReasons, nextSeenAttention, hasUnseenAttention, loadSeenAttention, saveSeenAttention } from '../src/lib/chat-unread'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}

console.log('\n5. missedYesterdayFrom reads only a real miss')
{
  const plan = [{ day: 'Monday', focus: 'Legs & Calves' }, { day: 'Tuesday', focus: 'Push' }]
  const days = (state: string) => [{ date: '2026-09-01', dayName: 'Monday', state }, { date: '2026-09-02', dayName: 'Tuesday', state: 'due' }]
  check('a missed yesterday is found, with its focus', missedYesterdayFrom(days('missed'), '2026-09-01', plan)?.focus === 'Legs & Calves')
  for (const s of ['done', 'partial', 'swapped', 'rest_chosen', 'rest', 'before_plan', 'due']) {
    check(`'${s}' is not a miss`, missedYesterdayFrom(days(s), '2026-09-01', plan) === null, s)
  }
  check('a yesterday outside the week (a Monday) is not judged', missedYesterdayFrom(days('missed'), '2026-08-31', plan) === null)
}

console.log('\n6. The model-side check-in ranks a missed yesterday where it belongs')
{
  const quiet: AccountabilityInput = {
    hour: 10, proteinEaten: 0, proteinTarget: 150, caloriesEaten: 0, caloriesTarget: 2500,
    waterMl: 0, waterTargetMl: 2500, streak: 0, daysSinceWeighIn: 2,
    sessionDueUnlogged: false, setsLoggedToday: 0, setsPlannedToday: 0, onTrackForGoal: null,
  }
  const line = pickAccountabilityCheckIn({ ...quiet, missedYesterday: { dayName: 'Monday', focus: 'Legs' } })
  check('a missed yesterday produces a check-in', !!line && /Yesterday/.test(line), line)
  check('...that states the fact without a verdict', !!line && !/shame|failed|should/i.test(line), line)
  check('...and says they did not rest or swap it, so the coach does not assume', !!line && /rested or swapped/.test(line), line)
  // Ranking: below a stalled mid-session (they are training NOW), above
  // today's-unlogged (an evening fact) and above the streak.
  const stalled = pickAccountabilityCheckIn({ ...quiet, missedYesterday: { dayName: 'Monday', focus: 'Legs' }, setsPlannedToday: 20, setsLoggedToday: 6 })
  check('a stalled session in progress still outranks it', !!stalled && /part-way/.test(stalled), stalled)
  const vsStreak = pickAccountabilityCheckIn({ ...quiet, missedYesterday: { dayName: 'Monday', focus: 'Legs' }, streak: 6 })
  check('it outranks the streak line', !!vsStreak && /Yesterday/.test(vsStreak), vsStreak)
  check('nothing changes when yesterday was fine', pickAccountabilityCheckIn(quiet) === null)
}

console.log('\n7. No React hook is called after App.tsx\'s early return')
{
  // THE BUG THIS SECTION EXISTS FOR, and it reached production.
  //
  // The attention effect in §4 was written under handleTabChange, a few lines
  // before the JSX — which is ~70 lines AFTER `if (!profile) {`. On the first
  // render profile is null, App returns early, and the effect never runs; once
  // the profile resolves the render goes past the return and it does. One more
  // hook than the previous render is precisely what React forbids. It threw
  // "Rendered more hooks than during the previous render", unmounted the tree,
  // and every user got a black screen on load.
  //
  // Nothing caught it: tsc and the bundler do not check hook ordering, §4 above
  // asserts the effect's CONTENT rather than its POSITION, and no gate renders
  // App. Ashley found it on her phone after the merge.
  //
  // Asserted over the WHOLE FILE rather than over the one effect, because the
  // defect is positional and any future hook can repeat it.
  const app = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')
  const returnIdx = app.indexOf('\n  if (!profile) {')
  check('the early return exists to measure against (sanity check on this check)', returnIdx > 0, returnIdx)

  const after = app.slice(returnIdx)
  // Only calls at component-body indentation (two spaces) count. A hook inside
  // a nested component, a callback or a JSX prop is a different scope and is
  // not a rules-of-hooks violation of THIS component.
  const offenders = [...after.matchAll(/^  (?:const .*= )?(useState|useEffect|useRef|useCallback|useMemo|useLayoutEffect|useReducer|useContext)\(/gm)]
    .map(m => ({
      hook: m[1],
      line: app.slice(0, returnIdx + (m.index ?? 0)).split('\n').length,
    }))
  check('no hook is called after it — a hook below an early return is a black screen on load',
    offenders.length === 0, offenders)

  // The effect that caused it now lives in ChatAssistant (the seen set moved
  // there on 6 Sep 2026 — see §8), so what is anchored here is the state it
  // used to drive, which is still declared in App and still has to sit above
  // the return. The check above is the one that actually guards the defect;
  // this one keeps a named example of it in place.
  const stateIdx = app.indexOf('const [chatAttention, setChatAttention] = useState(false)')
  check('the chat-attention state is above the early return', stateIdx > 0 && stateIdx < returnIdx, { stateIdx, returnIdx })
}

console.log('\n8. An unread coach reply is the third reason, and no reason hides another')
{
  const reply = (over: Partial<ChatMessage> = {}): ChatMessage =>
    ({ id: 'msg-1', role: 'assistant', content: 'Nice work.', status: 'complete', ...over })
  const said = (text: string): ChatMessage => ({ id: 'u-1', role: 'user', content: text, status: 'complete' })

  // --- what counts as unread -----------------------------------------------
  const reasonsFor = (messages: ChatMessage[]) => attentionReasons({ messages })

  check('a finished coach reply at the end of the transcript is a reason',
    reasonsFor([said('how did I do'), reply()]) === 'unread:msg-1', reasonsFor([said('how did I do'), reply()]))
  check('...but not once the trainee has answered it',
    reasonsFor([reply(), said('thanks')]) === '', reasonsFor([reply(), said('thanks')]))
  check('a reply still streaming is not a message yet',
    reasonsFor([said('hi'), reply({ status: 'pending', content: '' })]) === '')
  // A failed turn shows its own retry in the transcript. Lighting the button
  // for it sends the trainee to look at an error.
  check('a failed reply does not light it', reasonsFor([said('hi'), reply({ status: 'failed' })]) === '')
  // THE ONE THAT KEEPS THE BUTTON MEANINGFUL. The opener and the first-run
  // intro are composed on the client on every mount and never carry a DB id;
  // counting them lights the button every single day, which is the "a dot
  // that is always on is a dot nobody sees" failure BottomTabBar warns about.
  check('the client-composed opener does NOT light it — it has no id',
    reasonsFor([{ role: 'assistant', content: 'Morning Ashley — today\'s Push & Press.', status: 'complete' }]) === '')
  check('an empty transcript is no reason at all', reasonsFor([]) === '')

  // --- one reason: a message not seen (his 22 Dec 2026 brief) ---------------
  check('nothing but an unread message lights it: no finished session or missed day on its own', reasonsFor([said('hi')]) === '')
  check('a first run seeds the unread reply as already seen', nextSeenAttention(null, 'unread:msg-1', false) === 'unread:msg-1')
  check('being on the chat tab marks what is showing as seen, answered or not', nextSeenAttention('', 'unread:msg-1', true) === 'unread:msg-1')
  check('a later message lights it again', hasUnseenAttention('unread:msg-9', nextSeenAttention('unread:msg-1', 'unread:msg-9', false)))
  check('nothing live means nothing unseen', !hasUnseenAttention('', 'unread:msg-1'))

  // --- what survives a reload ----------------------------------------------
  {
    const store = new Map<string, string>()
    ;(globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, v) },
      removeItem: (k: string) => { store.delete(k) },
    }
    check('nothing written yet reads back as "never stored", not as "nothing seen"', loadSeenAttention('p1') === null)
    saveSeenAttention('p1', 'unread:msg-1')
    check('the seen message is persisted, so it stays read across a reload', loadSeenAttention('p1') === 'unread:msg-1' && !hasUnseenAttention('unread:msg-1', loadSeenAttention('p1')!))
    saveSeenAttention('p2', '')
    check('profiles do not share a seen set', loadSeenAttention('p2') === '' && loadSeenAttention('p1') === 'unread:msg-1')
  }
}

console.log('\n9. The ring and the pulse vanish at glow Off and stop under reduced motion')
{
  const css = readFileSync(join(ROOT, 'src/index.css'), 'utf8')
  const bar = readFileSync(join(ROOT, 'src/components/BottomTabBar.tsx'), 'utf8')

  // Brace-matched bodies for a rule or @keyframes block (keyframes nest, so
  // indexOf('}') is not enough). ALL of them, because a selector can appear
  // more than once — and matched only where the header STARTS a rule, so
  // `.chat-unread-ring` does not also pick up `[data-canvas="light"]
  // .chat-unread-ring`, and `@keyframes chatUnreadPulse` does not pick up
  // `...PulseLight`. Both of those silently returned the wrong block while
  // this section was being written, and every check passed on the wrong one.
  const blocks = (header: string): string[] => {
    const re = new RegExp(`(?:^|[\\n,{])\\s*${header.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{`, 'g')
    const out: string[] = []
    for (const m of css.matchAll(re)) {
      let depth = 0
      const i = css.indexOf('{', (m.index ?? 0) + m[0].length - 1)
      for (let j = i; j < css.length; j++) {
        if (css[j] === '{') depth++
        else if (css[j] === '}' && --depth === 0) { out.push(css.slice(i + 1, j)); break }
      }
    }
    return out
  }
  const block = (header: string): string => blocks(header)[0] ?? ''

  const FRAMES = ['chatUnreadPulse', 'chatUnreadRing']
  for (const name of FRAMES) {
    const body = block(`@keyframes ${name}`)
    check(`@keyframes ${name} exists`, body.length > 0)
    // THE GLOW-OFF GUARANTEE. Ashley asked for these to vanish when glow is
    // turned off. --glow-strength is 0 at "off", so every colour these
    // animate has to carry it in its ALPHA — a blur that shrinks to nothing
    // still paints if the alpha does not.
    const alphas = [...body.matchAll(/rgba\([^)]*var\(--glow-rgb\)\s*,\s*([^;]*?)\)\s*[;,]/g)].map(m => m[1])
    check(`...and every colour in it fades to nothing at glow Off (${alphas.length} found)`,
      alphas.length > 0 && alphas.every(a => a.includes('var(--glow-strength)')), alphas)
    // A transform is not a halo: it would keep pulsing at strength 0, which
    // is exactly what "vanishing when glow is turned off" rules out.
    check('...and animates no transform, which glow Off cannot switch off', !/transform/.test(body), body.slice(0, 120))
  }
  // The house rule for a DARK-canvas halo is both blur AND alpha (see the
  // glow-system comment). The light variants are flat drop shadows, where
  // the alpha alone does the vanishing — same as dsBloomInLight.
  for (const name of ['chatUnreadPulse', 'chatUnreadRing']) {
    const blurs = [...block(`@keyframes ${name}`).matchAll(/(\d+px)(?!\s*\*)/g)].map(m => m[0])
    check(`${name} scales its blur radii too, not just its alphas`,
      blurs.length === 0 && /calc\(\d+px \* var\(--glow-strength\)\)/.test(block(`@keyframes ${name}`)), blurs)
  }

  // The pulse starts and ends on .glow-mint-box's own resting shadow, so
  // adding or removing the class does not make the button jump.
  const resting = /0 0 calc\(12px \* var\(--glow-strength\)\) rgba\(var\(--glow-rgb\), calc\(\.90 \* var\(--glow-strength\)\)\),\s*0 0 calc\(24px \* var\(--glow-strength\)\) rgba\(var\(--glow-rgb\), calc\(\.45 \* var\(--glow-strength\)\)\)/
  check('the pulse rests exactly where .glow-mint-box already sits',
    resting.test(block('.glow-mint-box')) && resting.test(block('@keyframes chatUnreadPulse')))

  // Reduced motion strips the animations. What is LEFT has to still say
  // something, so the ring's resting border is glow-multiplied in the class
  // itself rather than only inside the keyframes.
  // There is more than one reduced-motion block in the file (onboarding has
  // its own); the pulse only has to be stopped by one of them.
  const reduced = blocks('@media (prefers-reduced-motion: reduce)')
  check('there are reduced-motion blocks to look in', reduced.length > 0, reduced.length)
  check('reduced motion stops the pulse', reduced.some(b => /\.chat-unread\s*,/.test(b)))
  check('...and the ring', reduced.some(b => /\.chat-unread-ring\s*,/.test(b)))
  check('...leaving a static ring behind, which still scales with glow',
    /border:\s*1\.5px solid rgba\(var\(--glow-rgb\), calc\([.\d]+ \* var\(--glow-strength\)\)\)/.test(block('.chat-unread-ring')))

  // The light-canvas versions of the pulse and the ring went with the light themes (27 Nov 2026) and came BACK with
  // them (19 Dec 2026, his "All 20, light and dark"): on paper the pulse breathes a drop shadow, never a halo, and
  // the ring does its job with its border. Keyed off the paper flag, never a theme name.
  check('on paper the pulse and the ring have their own versions, keyed off the paper flag',
    /\[data-canvas="light"\] \.chat-unread \{\s*animation-name: chatUnreadPulseLight;/.test(css)
    && /\[data-canvas="light"\] \.chat-unread-ring \{\s*animation-name: chatUnreadRingLight;/.test(css))

  // ...and the button actually wears them, only when something is waiting.
  check('the button wears the pulse only while something is waiting',
    /chatAttention \? 'chat-unread' : ''/.test(bar))
  check('the ring is drawn only then too', /\{chatAttention && \([\s\S]{0,400}className="chat-unread-ring"/.test(bar))
  // The dot survives both: at glow Off with reduced motion on it is the only
  // thing left saying the coach is waiting.
  // RE-ANCHORED 7 Sep 2026. This asserted that the dot is drawn UNDERNEATH the
  // ring — which was true, and which Ashley then saw on her phone: "we no
  // longer need the orange dot because the glowing outer ring now does that
  // job." It does, everywhere the ring is drawn.
  //
  // At glow Off it is not drawn: every colour in .chat-unread and
  // .chat-unread-ring is multiplied by --glow-strength, which [data-glow="off"]
  // sets to 0. Deleting the dot outright would leave that setting with no
  // unread signal at all — a silent regression behind a toggle. So the dot
  // became the FALLBACK, and the property to pin is exclusivity: exactly one
  // of them is visible in any given setting.
  check('the dot still exists, as the fallback', /data-testid="chat-attention-dot"[\s\S]{0,300}bg-amber-400/.test(bar))
  // BOTH HALVES, because the CSS alone is not the behaviour. A first version
  // pinned only the two rules below, and dropping `chat-attention-dot` from
  // the element's className sailed through: the rules matched nothing and the
  // dot reappeared beside the ring — exactly what Ashley reported. Caught by
  // mutation.
  check('...and the element actually carries the class those rules target',
    /data-testid="chat-attention-dot"[\s\S]{0,200}className="chat-attention-dot /.test(bar))
  check('...which is hidden by default, so it never sits beside the ring',
    /\.chat-attention-dot \{ display: none; \}/.test(css))
  check('...appearing only where the ring cannot be seen',
    /\[data-glow="off"\] \.chat-attention-dot \{ display: block; \}/.test(css))
  // If the ring ever stops depending on --glow-strength, the fallback stops
  // being needed and this pairing should be revisited rather than left.
  check('...which is still exactly the setting that erases the ring',
    /\[data-glow="off"\] \{ --glow-strength: 0; \}/.test(css))
}

console.log('\n10. A session\'s exercises read as a phrase, never as four dots (whole-app QA walk, 7 Nov 2026)')
{
  check('three or fewer: just the names', movementList(['Squat', 'Lunge', 'Plank']) === 'Squat, Lunge, Plank')
  check('more than three: "and more", no trailing dots', movementList(['Squat', 'Lunge', 'Plank', 'Carry']) === 'Squat, Lunge, Plank and more')
}

// ---------------------------------------------------------------------------
// A QUESTION NEVER HAS JUST ONE BUTTON (his words 26 Nov 2026, with a screenshot of "Feeling good for it?" over a single
// button: "Quick reply buttons dont give enough choice"). One button under a question reads as the only answer allowed.
// Every opener that ends on a question carries none (a question that wants his own words) or at least two.
// ---------------------------------------------------------------------------
console.log('\n11. An empty chat still greets them, about nothing')
{
  check('a greeting for each part of the day', new Set([8, 14, 20].map(emptyChatGreeting)).size === 3)
  check('...that claims no session, no rest day and nothing done or missed', [0, 8, 14, 20].every(h => !/rest|session|train|workout|miss|yesterday|ready|feeling good/i.test(emptyChatGreeting(h))))
}

if (failures > 0) { console.error(`\n${failures} check(s) failed\n`); process.exit(1) }
console.log('\nThe dot means an unread message, and an empty chat claims nothing.\n')
