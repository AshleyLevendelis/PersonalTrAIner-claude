// ---------------------------------------------------------------------------
// THE ONE THING THE COACH SAYS FIRST — and the ways an opener goes wrong.
//
// coach-opener.ts picks the first bubble of a fresh conversation from real
// state (see its header). Built from Ashley's "build it with your
// recommendations" after a generic chat blueprint was reviewed against this
// codebase. The failure modes an opener has are specific, so the checks are:
//
//   §1  priority — the thing that matters most is the thing said, and only
//       one thing is ever said
//   §2  Ashley's ruling — NO chips under the how-did-it-feel question
//   §3  every chip is a sentence the coach's existing tools can finish
//   §4  attention (the chat button's indicator) lights for exactly the two
//       opener kinds that want an answer, and the wiring in
//       ChatAssistant/App/BottomTabBar carries it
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
import { pickOpener, missedYesterdayFrom, movementList, sessionMovements, type OpenerInput } from '../src/lib/coach-opener'
import { SESSION_READY_CHIPS } from '../src/lib/coach-voice'
import { pickAccountabilityCheckIn, type AccountabilityInput } from '../src/lib/accountability'
import type { ChatMessage } from '../src/lib/types'
import { attentionReasons, nextSeenAttention, hasUnseenAttention, loadSeenAttention, saveSeenAttention } from '../src/lib/chat-unread'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}

const base: OpenerInput = {
  hour: 9,
  cutoffHour: 13,
  awaitingFeel: null,
  missedYesterday: null,
  planKnown: true,
  todaySession: { focus: 'Push & Press', movements: 'Barbell Bench Press, Overhead Press, Dips' },
  todayLogged: false,
  tomorrowSession: { dayName: 'tomorrow', focus: 'Pull & Hinge', lead: 'Deadlifts' },
}
const restDay: OpenerInput = { ...base, todaySession: null }
/** The plan has not arrived. Distinct from restDay, which is the plan saying there is nothing today. */
const planLoading: OpenerInput = { ...restDay, planKnown: false, tomorrowSession: null }

console.log('\n1. Priority: the thing that matters most is the one thing said')
{
  const feel = pickOpener({ ...base, awaitingFeel: { date: '2026-09-01', day: 'Monday', isToday: false }, missedYesterday: { dayName: 'Monday', focus: 'Legs' } })
  check('an unreviewed session outranks a missed day', feel.kind === 'session_feel', feel.kind)
  check('...and names the session, so the question is specific', /Monday/.test(feel.text), feel.text)

  const missed = pickOpener({ ...base, missedYesterday: { dayName: 'Monday', focus: 'Legs & Calves' } })
  check('a missed yesterday outranks today\'s session', missed.kind === 'missed_yesterday', missed.kind)
  check('...names what was missed', /Legs & Calves/.test(missed.text), missed.text)
  // The prompt's rule for a miss, applied to the opener's own words.
  check('...and follows the no-drama rule rather than shaming', /no drama/.test(missed.text) && !/should have|failed|streak/i.test(missed.text), missed.text)

  // THE ORDINARY DAY CHANGED ON 17 Sep 2026, and these five checks changed
  // with it. They used to assert that a training day ALWAYS opened with the
  // session — which is exactly what Ashley kept raising: "All it does is tell
  // me every time I speak to it about an upcoming workout." Her ruling, from
  // four options: keep it varied. So the session opener is still produced,
  // but only when the rotation reaches it.
  const afterNoticed = { ...base, lastOrdinaryKind: 'noticed' as const }
  const today = pickOpener(afterNoticed)
  check('a training day still gets its session line when the rotation reaches it',
    today.kind === 'training_today', today.kind)
  const done = pickOpener({ ...base, hour: 20 })
  check('past the training cutoff it becomes "how did it go"', done.kind === 'training_done_today', done.kind)
  const rest = pickOpener({ ...restDay, lastOrdinaryKind: 'noticed' })
  check('a rest day is the session slot\'s other half', rest.kind === 'rest_day', rest.kind)
  check('...and previews the next session, with its lead lift', /Pull & Hinge/.test(rest.text) && /Deadlifts/.test(rest.text), rest.text)
  const restNoNext = pickOpener({ ...restDay, tomorrowSession: null, lastOrdinaryKind: 'noticed' })
  check('...but says nothing about a next session when there is none', !/leads with/.test(restNoNext.text), restNoNext.text)

  // AN UNLOADED PLAN IS NOT A REST DAY. Ashley, 7 Sep 2026, from her phone:
  // "i opened the chat and I see a message telling me its a rest day but
  // today is not a rest day". The plan had not finished loading; todaySession
  // was null; null meant rest day. A slow morning network turned into a
  // confident claim about her training week.
  //
  // The two inputs below differ ONLY in planKnown, and they must not produce
  // the same opener — that equality is the bug, stated as a test.
  const unknown = pickOpener(planLoading)
  check('a plan that has not loaded is never announced as a rest day', unknown.kind !== 'rest_day', unknown.kind)
  check('...nor as a training day, in either direction',
    unknown.kind !== 'training_today' && unknown.kind !== 'training_done_today', unknown.kind)
  check('...it claims nothing about today at all',
    !/rest day|today's|today was|recovery/i.test(unknown.text), unknown.text)
  check('...and does not promise to be along in a moment, because it never updates',
    !/loading|one moment|just a sec|hang on|pulling up/i.test(unknown.text), unknown.text)
  check('...while still opening a conversation rather than going quiet',
    unknown.text.trim().length > 0 && unknown.chips.length > 0, unknown)
  check('...and does not put a dot on the tab — nothing is waiting on an answer', !unknown.attention)

  // The other half, and the one a naive fix breaks: a plan that HAS loaded
  // and has nothing scheduled is still a rest day, and must still say so.
  const genuineRest = pickOpener({ ...restDay, planKnown: true, lastOrdinaryKind: 'noticed' })
  check('a loaded plan with no session today is still a rest day', genuineRest.kind === 'rest_day', genuineRest.kind)

  // The signals that do not depend on the plan keep outranking it: an
  // unreviewed session and a missed day come from logged sessions and the
  // week strip, and losing them to a slow plan fetch would be a new bug of
  // the same shape.
  const feelWhileLoading = pickOpener({ ...planLoading, awaitingFeel: { date: '2026-09-06', day: 'Sunday', isToday: false } })
  check('an unreviewed session still gets asked about while the plan loads',
    feelWhileLoading.kind === 'session_feel', feelWhileLoading.kind)
  const missedWhileLoading = pickOpener({ ...planLoading, missedYesterday: { dayName: 'Monday', focus: 'Legs' } })
  check('...as does a missed day', missedWhileLoading.kind === 'missed_yesterday', missedWhileLoading.kind)

  // Exactly one thing. An opener that mentions two situations is a status
  // report, and the check-in rule this is modelled on forbids stacking.
  const stacked = pickOpener({ ...base, missedYesterday: { dayName: 'Monday', focus: 'Legs' }, hour: 20 })
  check('one situation per opener — a missed day does not also get "how did today go"', !/How'd it go/.test(stacked.text), stacked.text)
}

console.log('\n2. Ashley\'s ruling: no chips under the how-did-it-feel question')
{
  for (const isToday of [true, false]) {
    const o = pickOpener({ ...base, awaitingFeel: { date: '2026-09-02', day: 'Tuesday', isToday } })
    check(`the feel question (${isToday ? 'today' : 'a past day'}) carries NO chips`, o.chips.length === 0, o.chips)
  }
  // ...and every other kind may.
  check('a missed day carries chips', pickOpener({ ...base, missedYesterday: { dayName: 'Monday', focus: 'Legs' } }).chips.length > 0)
  check('a rest day carries chips', pickOpener({ ...restDay, lastOrdinaryKind: 'noticed' }).chips.length > 0)
  // His ruling 4 Dec 2026, "Four, balanced": short on time is said by typing; tired is the lighter-session road.
  check('a training day ahead carries the tired chip (the road to a lighter session)',
    pickOpener({ ...base, lastOrdinaryKind: 'noticed' }).chips.some(c => /tired/i.test(c)))
  check('...but not mid-session — trimming a session you are in is a different conversation',
    pickOpener({ ...base, todayLogged: true, lastOrdinaryKind: 'noticed' }).chips.length === 0,
    pickOpener({ ...base, todayLogged: true, lastOrdinaryKind: 'noticed' }).chips)
}

console.log('\n2b. The ordinary day is VARIED, and the session can never lead twice running')
{
  // ASHLEY, 17 Sep 2026, having raised it more than once: "All it does is tell
  // me every time I speak to it about an upcoming workout. Thats not what a
  // coach does." She was right, and the cause was HERE rather than in the
  // model's persona — five of the seven openers led with the session.
  // Her ruling, from four options: KEEP IT VARIED.
  const noticed = { text: 'nice one on Deadlifts — 120kg is a best. How\'s it feeling?' }
  const day = { ...base, noticed }

  // A FRESH CHAT DOES NOT OPEN WITH THE PLAN. This is the single check that
  // most directly answers what she reported.
  const first = pickOpener({ ...day, lastOrdinaryKind: null })
  check('a first-ever conversation opens with a check-in, not the session',
    first.kind === 'check_in', first.kind)
  check('...and says nothing about today\'s session at all',
    !/today's|Push|Bench/i.test(first.text), first.text)

  // THE ROTATION, WALKED. Deterministic, so this is provable rather than
  // sampled — the same reason nextPoolOption rotates instead of drawing.
  const walk: string[] = []
  let last: 'check_in' | 'noticed' | 'session' | null = null
  for (let i = 0; i < 6; i++) {
    const o = pickOpener({ ...day, lastOrdinaryKind: last })
    walk.push(o.kind)
    last = o.kind === 'check_in' ? 'check_in' : o.kind === 'noticed' ? 'noticed' : 'session'
  }
  check('three openers cycle rather than one repeating', new Set(walk).size === 3, walk)
  check('...in a stable order, every lap the same', walk.slice(0, 3).join() === walk.slice(3).join(), walk)
  // THE PROMISE, STATED AS A CHECK: never twice in a row, for any of them.
  check('...and no two neighbours are the same',
    walk.every((k, i) => i === 0 || k !== walk[i - 1]), walk)
  check('...the session appearing once per lap, not every time',
    walk.filter(k => k === 'training_today').length === 2, walk)

  // WITH NOTHING TO NOTICE the rotation must skip that slot rather than
  // inventing a fact — and must still not let the session lead twice running.
  const bare = { ...base, noticed: null }
  const a = pickOpener({ ...bare, lastOrdinaryKind: null })
  const b = pickOpener({ ...bare, lastOrdinaryKind: 'check_in' })
  const c = pickOpener({ ...bare, lastOrdinaryKind: 'session' })
  check('with nothing noticed it alternates instead', [a.kind, b.kind, c.kind].join() === 'check_in,training_today,check_in',
    [a.kind, b.kind, c.kind])
  check('...and never invents something to have noticed',
    ![a, b, c].some(o => o.kind === 'noticed'), [a.kind, b.kind, c.kind])

  // A REST DAY IS THE SAME SLOT'S OTHER HALF, so it rotates too — the old
  // rest-day line swung round to tomorrow's session every single time.
  const restRotation = pickOpener({ ...restDay, noticed, lastOrdinaryKind: null })
  check('a rest day opens with a check-in too, not tomorrow\'s session',
    restRotation.kind === 'check_in', restRotation.kind)
  check('...and mentions no session', !/Pull & Hinge|Deadlifts|leads with/.test(restRotation.text), restRotation.text)

  // EVENTS ARE NOT SMALL TALK. An unreviewed session or a missed day still
  // outranks the whole rotation, whatever came last — those are the things a
  // coach genuinely opens with, and Ashley's complaint was never about them.
  const feelFirst = pickOpener({ ...day, lastOrdinaryKind: 'check_in', awaitingFeel: { date: '2026-09-07', day: 'Sunday', isToday: false } })
  check('an unreviewed session still outranks the rotation', feelFirst.kind === 'session_feel', feelFirst.kind)
  const missedFirst = pickOpener({ ...day, lastOrdinaryKind: 'check_in', missedYesterday: { dayName: 'Monday', focus: 'Legs' } })
  check('...and so does a missed day', missedFirst.kind === 'missed_yesterday', missedFirst.kind)

  // THE CHECK-IN IS ABOUT THE PERSON, and reads right for the time of day.
  const morning = pickOpener({ ...day, hour: 9, lastOrdinaryKind: null })
  const evening = pickOpener({ ...day, hour: 20, cutoffHour: 23, lastOrdinaryKind: null })
  check('the check-in fits the hour', /morning/i.test(morning.text) && /evening/i.test(evening.text),
    [morning.text, evening.text])
  check('...and its chips are not about the plan either',
    morning.chips.every(c => !/session|workout|today's/i.test(c)), morning.chips)
}

console.log('\n3. Every chip is a sentence the coach\'s existing tools can finish')
{
  const chat = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
  const allChips = [
    ...pickOpener(base).chips,
    ...pickOpener(restDay).chips,
    ...pickOpener({ ...base, missedYesterday: { dayName: 'Monday', focus: 'Legs' } }).chips,
  ]
  check('chips are full sentences, not labels (they are SENT on tap)', allChips.every(c => c.split(' ').length >= 3), allChips)
  // The missed-day chips map to things that exist: training today needs no
  // tool at all, and "call yesterday a rest day" needs propose_rest_day to
  // accept a DATE — which it does. A "move it to tomorrow" chip was left out
  // on purpose: the only schedule tool changes the week permanently.
  check('propose_rest_day accepts a date, so "call yesterday a rest day" can be honoured',
    /name: "propose_rest_day"[\s\S]{0,1200}date: \{/.test(chat))
  const missedChips = pickOpener({ ...base, missedYesterday: { dayName: 'Monday', focus: 'Legs' } }).chips
  check('no chip promises a one-off reschedule the coach cannot do', !missedChips.some(c => /move|tomorrow|next/i.test(c)), missedChips)
  // The trim chip maps to propose_volume_change, direction lighter.
  check('propose_volume_change exists for the short-on-time chip', /name: "propose_volume_change"/.test(chat) && /"lighter"/.test(chat))
}

console.log('\n4. Attention: the chat button lights for exactly the opener kinds that want an answer')
{
  check('an unreviewed session wants an answer', pickOpener({ ...base, awaitingFeel: { date: '2026-09-02', isToday: true } }).attention)
  check('a missed day wants an answer', pickOpener({ ...base, missedYesterday: { dayName: 'Monday', focus: 'Legs' } }).attention)
  // A dot that is on every training day is a dot nobody sees.
  check('an ordinary training day does NOT', !pickOpener(base).attention)
  check('a finished-looking training day does NOT', !pickOpener({ ...base, hour: 20 }).attention)
  check('a rest day does NOT', !pickOpener(restDay).attention)

  const chatUi = readFileSync(join(ROOT, 'src/components/ChatAssistant.tsx'), 'utf8')
  const app = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')
  const bar = readFileSync(join(ROOT, 'src/components/BottomTabBar.tsx'), 'utf8')
  // The same rule, stated in ChatAssistant without going through pickOpener.
  // Pinned here so the tab and the bubble cannot drift apart.
  check('ChatAssistant feeds the same two facts into the reason set',
    /awaitingFeelDate: feelContext\?\.awaiting\?\.date \?\? null/.test(chatUi) && /missedYesterdayDay: missedYesterday\?\.dayName \?\? null/.test(chatUi))
  check('...and the transcript, so an unread reply is the third reason', /attentionReasons\(\{[\s\S]{0,240}\n\s+messages,\n\s+\}\)/.test(chatUi))
  check('...judged against a seen SET, not one flag', /hasUnseenAttention\(activeAttention, seenAttention\)/.test(chatUi))
  check('...and reports the verdict upward', /onAttentionChange\?\.\(hasAttention\)/.test(chatUi))
  check('...knowing whether the chat is actually on screen', /chatVisible=\{activeTab === 'chat'\}/.test(app))
  check('App receives it', /onAttentionChange=\{setChatAttention\}/.test(app))
  check('...and never shows it while already on the chat tab', /chatAttention=\{chatAttention && activeTab !== 'chat'\}/.test(app))
  // The bug that made three reasons necessary: a single seen-flag upstream
  // remembers that ONE thing was looked at, so a new coach reply arriving
  // under an already-seen feel question could never light the button. If a
  // flag ever comes back here, that failure mode comes back with it.
  // Comments stripped first — App.tsx's own note records why the flag went,
  // and an absence check that a comment can satisfy proves nothing.
  const appCode = app.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  check('...with no second seen-flag left in App to swallow one of them', !/attentionSeen/.test(appCode))
  check('the tab bar draws it', /data-testid="chat-attention-dot"/.test(bar))
  // The wording changed on 6 Sep 2026 when the assistant took one name in UI
  // text ("Personal TrAIner" everywhere). What this check is FOR is unchanged:
  // the dot is a coloured circle, so a screen reader has to be told what it
  // means or the signal exists only for people who can see it.
  check('...and says so to a screen reader', /your Personal TrAIner has something for you/.test(bar))

  // The opener composes from the LIVE week, not the base plan, so a
  // mesocycle user is told about the right day.
  check('the opener reads the live week\'s days', /const liveWeekDays = liveWeekPlanOf\(mesocycle, openerWeek, exercisePlan\)\.days/.test(chatUi))
  check('...and the week strip\'s own states decide "missed"', /missedYesterdayFrom\(trainingWeek\.days, yesterdayDate, liveWeekDays\)/.test(chatUi))
  // 6 Nov 2026: the opener may now be in the coach's own words (her "Coach writes, app checks"), and the
  // buttons ride on whichever words show, the coach's or the fixed ones.
  check('chips ride on the opener message', /const chips = opener\.chips\.length > 0 \? opener\.chips : undefined/.test(chatUi)
    && /content: coach \?\? content, [^\n]*quickReplies: chips/.test(chatUi))

  // THE OTHER HALF OF THE 7 SEP FIX. pickOpener can only be honest about a
  // missing plan if it is TOLD the plan is missing, and the opener can only
  // avoid the honest-but-empty line by waiting a beat for the plan to land.
  // Both halves are here because either alone leaves the bug half-fixed: a
  // planKnown that is always true restores the rest-day claim, and a wait
  // that skips the plan makes the neutral opener the ordinary one.
  check('planKnown is read from the plan itself, not assumed',
    /const planKnown = liveWeekDays\.length > 0/.test(chatUi))
  check('...and handed to the opener', /^\s+planKnown,$/m.test(chatUi))
  check('the opener waits for the plan before it finalises',
    /if \(proactiveData && feelContext && !trainingWeek\.loading && planKnown\) \{ finalize\(\); return \}/.test(chatUi))
  check('...re-running when the plan arrives rather than sitting on the timer',
    /trainingWeek\.loading, planKnown, messages\]/.test(chatUi))
  // A timer restarted on every input's arrival is a bound that slides: five
  // staggered arrivals could hold the first bubble far past the number
  // written down. The deadline is an instant, fixed on the first run.
  check('...under a deadline that does not restart with each input',
    /openerDeadlineRef\.current == null\) openerDeadlineRef\.current = Date\.now\(\) \+ OPENER_MAX_WAIT_MS/.test(chatUi)
    && /setTimeout\(finalize, Math\.max\(0, openerDeadlineRef\.current - Date\.now\(\)\)\)/.test(chatUi))
  check('...and that deadline is a real ceiling, in seconds not minutes',
    /const OPENER_MAX_WAIT_MS = (\d+)/.test(chatUi)
    && Number(/const OPENER_MAX_WAIT_MS = (\d+)/.exec(chatUi)![1]) <= 5000,
    /const OPENER_MAX_WAIT_MS = \d+/.exec(chatUi)?.[0])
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
  const reasonsFor = (messages: ChatMessage[], feel: string | null = null, missed: string | null = null) =>
    attentionReasons({ awaitingFeelDate: feel, missedYesterdayDay: missed, messages })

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

  // --- the three compose, in a stable order --------------------------------
  const all = reasonsFor([said('hi'), reply()], '2026-09-05', 'Thursday')
  check('all three reasons can be live at once', all === 'feel:2026-09-05|missed:Thursday|unread:msg-1', all)
  check('each carries the identity of the thing wanting an answer, not just its kind',
    reasonsFor([], '2026-09-05') !== reasonsFor([], '2026-09-04'))

  // --- the seen set ---------------------------------------------------------
  // Nothing stored yet: the transcript on screen is what they last read
  // (chat-cache.ts writes it in the same tick they saw it), so shipping this
  // must not light the button for a conversation finished days ago. The two
  // opener reasons are deliberately NOT seeded — they re-arm on a fresh mount
  // today and this change does not touch that.
  check('a first run seeds the unread reply as already seen',
    nextSeenAttention(null, 'feel:2026-09-05|unread:msg-1', false) === 'unread:msg-1',
    nextSeenAttention(null, 'feel:2026-09-05|unread:msg-1', false))
  check('...and seeds nothing else, so an open feel question still nudges',
    !hasUnseenAttention('unread:msg-1', nextSeenAttention(null, 'unread:msg-1', false)) &&
    hasUnseenAttention('feel:2026-09-05|unread:msg-1', nextSeenAttention(null, 'feel:2026-09-05|unread:msg-1', false)))
  check('being on the chat tab marks everything showing as seen, answered or not',
    nextSeenAttention('', 'feel:2026-09-05|unread:msg-1', true) === 'feel:2026-09-05|unread:msg-1')
  check('a reason that goes away is dropped, so the same kind can nudge again later',
    nextSeenAttention('missed:Thursday', 'feel:2026-09-05', false) === '')

  // --- the bug the seen SET exists for --------------------------------------
  // Ashley opened the chat on an unanswered feel question, went back to
  // another tab, and a later coach reply never lit the button: one seen-flag
  // was already set and there was nothing to distinguish the two.
  {
    const seenTheFeelQuestion = nextSeenAttention('', 'feel:2026-09-05', true)
    const replyArrives = 'feel:2026-09-05|unread:msg-9'
    check('a new reply under an already-seen feel question DOES light the button',
      hasUnseenAttention(replyArrives, nextSeenAttention(seenTheFeelQuestion, replyArrives, false)))
    // ...and the mirror image: reading the reply must not re-light the button
    // for the feel question they already looked at.
    const afterReading = nextSeenAttention(replyArrives, replyArrives, true)
    check('...and reading it does not re-light the feel question they already saw',
      !hasUnseenAttention('feel:2026-09-05', nextSeenAttention(afterReading, 'feel:2026-09-05', false)))
  }
  check('nothing live means nothing unseen', !hasUnseenAttention('', 'feel:2026-09-05'))

  // --- what survives a reload ----------------------------------------------
  // Only the message id. It is durable, so a reply read yesterday must not
  // light the button again after a reload; feel/missed are re-derived from
  // live state on every mount and keeping them out leaves that as it was.
  {
    const store = new Map<string, string>()
    ;(globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => { store.set(k, v) },
      removeItem: (k: string) => { store.delete(k) },
    }
    check('nothing written yet reads back as "never stored", not as "nothing seen"',
      loadSeenAttention('p1') === null)
    saveSeenAttention('p1', 'feel:2026-09-05|missed:Thursday|unread:msg-1')
    check('only the unread reason is persisted', loadSeenAttention('p1') === 'unread:msg-1', loadSeenAttention('p1'))
    check('...so the reply stays read across a reload',
      !hasUnseenAttention('unread:msg-1', loadSeenAttention('p1')!))
    check('...and the feel question still nudges after one, as it did before this change',
      hasUnseenAttention('feel:2026-09-05', loadSeenAttention('p1')!))
    saveSeenAttention('p2', 'feel:2026-09-05')
    check('a profile with nothing durable to remember stores an empty set, not null',
      loadSeenAttention('p2') === '')
    check('profiles do not share a seen set', loadSeenAttention('p1') === 'unread:msg-1')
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
  const said = pickOpener({ ...base, lastOrdinaryKind: 'noticed', todaySession: { focus: 'Legs', movements: movementList(['Squat', 'Lunge', 'Plank', 'Carry', 'Calf Raise']) } } as OpenerInput).text
  check('...so the opener\'s sentence ends in one full stop', !/\.\.|…\./.test(said) && /and more/.test(said), said)
  const src = readFileSync(join(ROOT, 'src/components/ChatAssistant.tsx'), 'utf8')
  check('every list of a session\'s exercises in the chat goes through it (no hand-built "..." left)',
    !/exercises\.map\(e => e\.name\)\.slice\(0, 3\)/.test(src) && !/length > 3 \? '(\.\.\.|…)'/.test(src) && (src.match(/sessionMovements\(/g) ?? []).length >= 3 && !/movementList\(/.test(src))
  // 18 Nov 2026 (phone walk): the welcome named the warm-up drill first ("Clamshell, Front Squat, Overhead Carry and more").
  const day = [{ name: 'Clamshell', tier: 'tier_0_primer' }, { name: 'Front Squat', tier: 'tier_1_primary' }, { name: 'Overhead Carry', tier: 'tier_2_secondary' }, { name: 'Pallof Press', tier: 'tier_3_isolation' }, { name: 'Calf Raises', tier: 'tier_3_isolation' }]
  check('a session is named by its lifts, not by its warm-up drill', sessionMovements(day) === 'Front Squat, Overhead Carry, Pallof Press and more', sessionMovements(day))
  check('...a session that is only warm-up drills still names them', sessionMovements([{ name: 'Clamshell', tier: 'tier_0_primer' }, { name: 'Leg Swings', tier: 'tier_0_primer' }]) === 'Clamshell, Leg Swings')
  check('...and one with no tiers recorded (a logged day) is listed as it stands', sessionMovements([{ name: 'Squat' }, { name: 'Lunge' }]) === 'Squat, Lunge')
}

// ---------------------------------------------------------------------------
// A QUESTION NEVER HAS JUST ONE BUTTON (his words 26 Nov 2026, with a screenshot of "Feeling good for it?" over a single
// button: "Quick reply buttons dont give enough choice"). One button under a question reads as the only answer allowed.
// Every opener that ends on a question carries none (a question that wants his own words) or at least two.
// ---------------------------------------------------------------------------
console.log('\n11. A question never has just one button')
{
  const feel = { date: '2026-09-15', day: 'Tuesday', isToday: false }
  const every: [string, OpenerInput][] = [
    ['welcome_back', { ...base, breakDays: 14 }],
    ['session_feel', { ...base, awaitingFeel: feel }],
    ['missed_yesterday', { ...base, missedYesterday: { focus: 'Legs' } as never }],
    ['plan_unknown', planLoading],
    ['session_moved', { ...restDay, movedTo: { dayName: 'Friday' } }],
    ['recovery_flag', { ...base, recovery: { line: 'X.' } }],
    ['training_done_today', { ...base, hour: 20 }],
    ['training_done_today', { ...base, hour: 20, todayLogged: true }],
    ['training_today', { ...base, lastOrdinaryKind: 'noticed' }],
    ['rest_day', { ...restDay, lastOrdinaryKind: 'noticed' }],
    ['check_in', { ...base, lastOrdinaryKind: 'session' }],
    ['noticed', { ...base, lastOrdinaryKind: 'check_in', noticed: { text: 'your squat went up 5kg this week.' } }],
  ]
  const picked = every.map(([kind, input]) => ({ want: kind, o: pickOpener(input) }))
  check('every kind of opener was reached (the fixture binds)', picked.every(p => p.o.kind === p.want), picked.filter(p => p.o.kind !== p.want).map(p => `${p.want} -> ${p.o.kind}`))
  const lone = picked.filter(p => /\?\s*$/.test(p.o.text) && p.o.chips.length === 1).map(p => `${p.o.kind}: ${p.o.text}`)
  check('no opener that ends on a question has exactly one button', lone.length === 0, lone)
  check('...and the detector fires on the old shape (a question over one button)', /\?\s*$/.test('Feeling good for it?') && ["I'm short on time today"].length === 1)
  const today = pickOpener({ ...base, lastOrdinaryKind: 'noticed' })
  // HIS RULING 4 DEC 2026, "Four, balanced" (over "lead with a yes" and "two positives"): exactly these four.
  check('"Feeling good for it?" carries his four: Feeling good · A bit tired · Something hurts · Can\'t today', JSON.stringify(today.chips) === JSON.stringify(['Feeling good', 'A bit tired', 'Something hurts', "Can't today"]) && JSON.stringify(today.chips) === JSON.stringify(SESSION_READY_CHIPS), today.chips)
  check('...the yes first, and "Short on time" is no longer a button (said by typing)', today.chips[0] === 'Feeling good' && !today.chips.some(c => /short on time/i.test(c)))
  check('...all four different, and no more than the chat draws under one message (four)', new Set(SESSION_READY_CHIPS).size === 4)
  const happened = pickOpener({ ...base, hour: 20 })
  check('"did today\'s session happen?" has its three honest answers (it had none)', /happen\?$/.test(happened.text) && happened.chips.length === 3 && /trained/.test(happened.chips[0]) && /later/.test(happened.chips[1]) && /didn't happen/.test(happened.chips[2]), happened)
  check('how a finished session WENT still has no buttons: his own words are the point', pickOpener({ ...base, hour: 20, todayLogged: true }).chips.length === 0 && pickOpener({ ...base, awaitingFeel: feel }).chips.length === 0)
  const rest = pickOpener({ ...restDay, lastOrdinaryKind: 'noticed' })
  check('a rest day\'s "how\'s the recovery going?" leads with two answers to that question', rest.chips.length === 4 && rest.chips[0] === 'Feeling fresh' && rest.chips[1] === "I'm still sore", rest.chips)
  const checkIn = pickOpener({ ...base, lastOrdinaryKind: 'session' })
  check('a check-in leads with two answers to "how\'s it going?"', checkIn.chips.length === 4 && checkIn.chips[0] === 'All good today' && checkIn.chips[1] === "It's been a rough one", checkIn.chips)
  const coach = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
  check('the coach is told the same rule for its own replies', /A QUESTION NEVER HAS JUST ONE BUTTON/.test(coach) && /Never a lone "Yes"/.test(coach))
}

if (failures > 0) { console.error(`\n${failures} check(s) failed\n`); process.exit(1) }
console.log('\nOne thing said first, no chips under the question that wants a sentence, and the dot means it.\n')
