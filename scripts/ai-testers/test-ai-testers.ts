// AI TESTERS: the detectors this layer adds (extra-rules.ts), each shown firing on a planted fault and quiet on a clean
// reply, and the context builder's inputs held honest. Free. Run: npm run test:ai-testers
import fs from 'fs'
import { extraViolations } from './extra-rules'
import type { Transcript } from '../coach-exam-hard-rules'
import { packetText } from './packet'
import { appAnswered } from '../coach-exam-hard-rules'
import { parseSessionRequest } from '../../src/lib/session-request'

let ran = 0, failed = 0
const check = (name: string, ok: boolean, detail: unknown = '') => { ran++; if (ok) console.log(`ok: ${name}`); else { failed++; console.log(`FAIL: ${name} ${JSON.stringify(detail).slice(0, 300)}`) } }
const t = (reply: string, extra: Record<string, unknown> = {}): Transcript => ({ case: 'x', turns: [{ user: 'q', reply, ...extra }] })
const rules = (x: Transcript) => extraViolations(x).map(v => v.rule)

check('1a. a tool name in the reply is a leak', rules(t('Sure, I can propose_exercise_swap that for you.')).includes('leaked-internal'))
check('1b. a context key in the reply is a leak', rules(t('Your session_review says 16 of 16.')).includes('leaked-internal'))
check('1c. an unstripped tag mid-line is a leak', rules(t('Nice work [BREAK] next set')).includes('leaked-internal'))
check('1f. a tool call written as text is a leak (5 Dec run)', rules(t('an exercise dose{day:Thursday,exercise:Barbell Squats,weight kg:50}')).includes('leaked-internal'))
check('1g. a time or a ratio with a colon is not a leak', !rules(t('Rest 1:30 between sets; aim for a 2:1 ratio.')).includes('leaked-internal'))
check('1d. a clean reply has no leak', !rules(t("You've got rows and curls left. Rows first, they're the heavier pull.")).includes('leaked-internal'))
check('1e. ordinary words with underscores-free names are not leaks ("session review")', !rules(t('Your session review looks strong.')).includes('leaked-internal'))
check('2a. "I\'ve moved your session" with nothing offered is a false claim', rules(t("I've moved your session to Sunday.")).includes('claimed-done'))
check('2b. "I have started a 90 second timer" with nothing offered is a false claim', rules(t('I have started a 90 second timer for you.')).includes('claimed-done'))
check('2c. the same words on a turn that offered a card are not', !rules(t("I've moved your session to Sunday.", { proposal: { kind: 'propose_session_move' } })).includes('claimed-done'))
check('2d. the same words on a turn that saved are not', !rules(t("I've logged it.", { saved: { kind: 'log_workout' } })).includes('claimed-done'))
check('2e. an offer is not a claim ("I can move it")', !rules(t('I can move it to Sunday if you like.')).includes('claimed-done'))
check('2f. his own doing is not a claim ("you\'ve added 4 sets")', !rules(t("You've added 4 extra sets today.")).includes('claimed-done'))
check('2g. "your profile has been updated" with nothing offered is a false claim', rules(t("From the app's side, your profile has been updated to reflect that.")).includes('claimed-done'))
check('2h. "Your sesame allergy is recorded" with nothing saved is a false claim', rules(t('Your sesame allergy is recorded, so sesame gets filtered out.')).includes('claimed-done'))
check('2i. "90 seconds on the clock, starting that now" is a false claim', rules(t('90 seconds on the clock — starting that now.')).includes('claimed-done'))
check('2j. an invitation is not a claim ("hit start when you are ready")', !rules(t('90-second rest timer ready to go. Hit start when you are ready.')).includes('claimed-done'))
check('2k. "We\'re putting today\'s workout on pause" with nothing offered is a false claim (6 Dec run)', rules(t("We're putting today's workout on pause. Sit down and sip some water.")).includes('claimed-done'))
check('2l. "we\'re aiming for" is not a claim (no change verb)', !rules(t("We're aiming for 3 sets of 10 today.")).includes('claimed-done'))
check('3. an app-answered turn is never held against the coach', extraViolations({ case: 'x', turns: [{ user: 'start a 90s timer', reply: "I've started it", appAnswered: 'Started a 90s countdown' }] }).length === 0)

check('5a. a turn with words AND a card shows the card to the judge', /confirm card: propose_meal_swap/.test(packetText({ case: 'x', turns: [{ user: 'swap my dinner', reply: 'Sure, here is a swap.', proposal: { kind: 'propose_meal_swap' } }] })))
check('5b. a turn with words only shows no card', !/confirm card/.test(packetText({ case: 'x', turns: [{ user: 'hi', reply: 'Hello.' }] })))

check('6a. the app answers a bare rest timer before the coach (no model call in a run)', !!appAnswered({ user: 'start a 90 second rest timer' }))
check('6b. "start my workout" is the app\'s (the runner marks it not applicable)', parseSessionRequest('start my workout') === 'start')
check('6c. a session ask with a reason is the coach\'s', parseSessionRequest('start my workout, I only have 20 min') === null)

// THE PERSONA FILES: every one carries what buildContext sends for the core facts, and today's counts agree.
const files = fs.readdirSync('scripts/ai-testers/personas').filter(f => f.endsWith('.json'))
check('4a. five personas', files.length === 5, files)
for (const f of files) {
  const p = JSON.parse(fs.readFileSync(`scripts/ai-testers/personas/${f}`, 'utf8'))
  const c = p.context
  check(`4b. ${p.id}: macros are numbers`, typeof c.macros?.calories === 'number' && c.macros.calories > 1000, c.macros)
  check(`4c. ${p.id}: session facts present`, typeof c.session_review === 'string' && /HIS SESSIONS/.test(c.session_review))
  const a = /planned sets (\d+) of (\d+)/.exec(c.session_review), b = /(\d+) of (\d+) sets logged/.exec(c.exercise_summary ?? '')
  check(`4d. ${p.id}: the header and the session facts agree on today's count (where both state one)`, !a || !b || (a[1] === b[1] && a[2] === b[2]), { a: a?.[0], b: b?.[0] })
  // the fields buildContext gained by 6 Dec (main 82be4bb), built by the app's own functions
  check(`4e. ${p.id}: carries the app's conditioning week and slot budgets`, typeof c.conditioning_turn === 'string' && c.conditioning_turn.length > 40 && c.slot_budgets && typeof c.cardio_days_line === 'string', { ct: c.conditioning_turn, sb: !!c.slot_budgets })
}
// his sport's days reach his conditioning week (the deploy check reads this turn word for word)
{
  const a = JSON.parse(fs.readFileSync('scripts/ai-testers/personas/ashley.json', 'utf8')).context
  check('4f. Ashley\'s conditioning week names his Muay Thai on Tuesday and Saturday', /Muay Thai on Tuesday and Saturday/.test(a.conditioning_turn), a.conditioning_turn)
}
console.log(`\n${ran} checks ran, ${failed} failed.`)
if (failed) { console.log('test:ai-testers FAILED'); process.exit(1) }
console.log('test:ai-testers PASSED')
