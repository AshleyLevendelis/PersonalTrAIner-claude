// HOW MANY CARDIO DAYS, ANSWERED THEN OFFERED (his report 5 Dec 2026; the lead's CSCS ruling). His question "I want to
// lose fat and also improve my cardio for muay thai. How can I best do that?" got only "How many cardio days a week:
// none, one, two or three?". Held by behaviour: the recommendation from his week, the answer's four lines, the offer
// with the recommended count first, a bare request asked with the recommendation marked, an existing count said; and
// by source: the chat's cardio-days branch answers instead of the bare question, a tapped button builds the card, the
// coach is told the number, Profile marks the same number.
import { readFileSync } from 'node:fs'
import {
  recommendCardioDays, cardioDaysForSport, cardioDaysTurn, cardioDaysAnswerLines, cardioDaysChips, cardioDaysChip,
  readCardioDaysChip, cardioDaysPickerOptions, cardioDaysContextLine, asksHowOrWhat,
} from '../src/lib/cardio-days-advice'
import { cardioSplitFor, sportSessionsAWeek } from '../src/lib/cardio-days'
import { CARDIO_DAYS_REFUSALS } from '../src/lib/coach-routes/cardio-days'
import type { UserProfile } from '../src/lib/types'

let ran = 0
let failures = 0
function check(name: string, ok: boolean, detail: unknown = '') {
  ran++
  if (ok) console.log(`ok: ${name}`)
  else { failures++; console.log(`FAIL: ${name}${detail !== '' ? ` (${JSON.stringify(detail)})` : ''}`) }
}
const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const muayThai = (days: string[]) => ({ name: 'Muay Thai', intensity: 0.8, days, movement_demands: ['striking'] })
const profile = (n: number, extra: Partial<UserProfile> = {}) => ({
  training_days: WEEK.map((day, i) => ({ day, available: i < n })),
  training_experience: 'intermediate', recovery_capacity: 'moderate', concurrent_activities: [],
  cardio_days_per_week: 0, running_goal: null, injuries: [], health_conditions: [], fitness_goal: 'fat_loss', ...extra,
}) as unknown as UserProfile
const HIS = 'I want to lose fat and also improve my cardio for muay thai. How can I best do that?'
const thai3 = profile(5, { concurrent_activities: [muayThai(['Tuesday', 'Thursday', 'Saturday'])] as never })
const thai5 = profile(5, { concurrent_activities: [muayThai(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Saturday'])] as never })
const noSport = profile(5)
const chipsOf = (t: string) => (/\[QUICK_REPLIES: (.*)\]/.exec(t)?.[1] ?? '').split(' | ').filter(Boolean).map(c => c.replace(/^"|"$/g, ''))
const prose = (t: string) => t.replace(/\n\[QUICK_REPLIES:[^\]]*\]/, '')

console.log('1. The recommendation, from his week')
check('sport sessions are counted from the sport that counts as training load', sportSessionsAWeek(thai3) === 3 && sportSessionsAWeek(noSport) === 0)
check('an easy once-a-week class counts nothing', sportSessionsAWeek(profile(5, { concurrent_activities: [{ name: 'Yoga', intensity: 0.3, days: ['Sunday'], movement_demands: [] }] as never })) === 0)
check('bands: 0-3 sessions two days, 4 or more one', [0, 1, 2, 3].every(n => cardioDaysForSport(n) === 2) && cardioDaysForSport(4) === 1 && cardioDaysForSport(6) === 1)
check('Muay Thai three times a week, five training days: two', recommendCardioDays(thai3).recommended === 2)
check('...and none of them intervals', recommendCardioDays(thai3).intervalsAllowed === false)
check('no sport: two, one may be intervals', recommendCardioDays(noSport).recommended === 2 && recommendCardioDays(noSport).intervalsAllowed === true)
check('five classes a week: one', recommendCardioDays(thai5).recommended === 1)
check('three training days: one (lifting keeps two)', recommendCardioDays(profile(3)).recommended === 1)
check('two training days: none', recommendCardioDays(profile(2)).recommended === 0)
check('a running goal: none', recommendCardioDays(profile(5, { running_goal: 'run_5k' as never })).recommended === 0)

console.log('\n2. The plan builds what the answer says')
const thaiSplit = cardioSplitFor({ ...thai3, cardio_days_per_week: 2 } as never)
check('with his sport, every cardio day is steady', !!thaiSplit && thaiSplit.cardioDays.length === 2 && thaiSplit.cardioDays.every(c => c.kind === 'steady'), thaiSplit)
const plainSplit = cardioSplitFor({ ...noSport, cardio_days_per_week: 2 } as never)
check('with no sport, two days are one intervals and one steady', !!plainSplit && plainSplit.cardioDays.filter(c => c.kind === 'intervals').length === 1, plainSplit)

console.log('\n3. His question: the answer first, then the offer')
const turn = cardioDaysTurn(thai3, HIS)
const answer = cardioDaysAnswerLines(thai3, HIS)
check('his message is a question', asksHowOrWhat(HIS))
check('never the bare slot question', turn.trim() !== CARDIO_DAYS_REFUSALS.count && !turn.startsWith('How many cardio days'), turn)
check('the answer is four lines at most', answer.length >= 3 && answer.length <= 4, answer)
check('fat loss: the calorie target, cardio cannot out-train it, keep the lifting', /calorie target/.test(answer[0]) && /out-train/.test(answer[0]) && /lifting/.test(answer[0]) && /muscle/.test(answer[0]))
check('his sport is named as his hard conditioning, and the gap is an easy base', answer.some(l => /3 Muay Thai sessions/.test(l) && /hard conditioning/.test(l) && /easy aerobic base/.test(l)))
check('a recommended number with a reason from his week', answer.some(l => /two cardio days/.test(l) && /30-45 minutes/.test(l) && /all easy/.test(l)))
check('the talk test', answer.some(l => /talk test/.test(l)))
check('no heart rate number and no zone', !/\b\d{2,3}\s*(?:bpm|beats)|\bzone\s*\d|%\s*of\s*max/i.test(prose(turn)), turn)
check('the answer comes before the offer', prose(turn).indexOf('talk test') < prose(turn).indexOf('Want me to add two easy cardio days'), turn)
check('the offer is one question, after the answer', (prose(turn).match(/\?/g) ?? []).length === 1 && /Want me to add two easy cardio days to your week\?$/.test(prose(turn).trim()), turn)
const chips = chipsOf(turn)
check('buttons: the recommended count first, marked', chips[0] === '2 cardio days (recommended)', chips)
check('...then the others, then Not now, four at most', chips.length <= 4 && chips.includes('1 cardio day') && chips[chips.length - 1] === 'Not now', chips)
check('no sport: the answer says one steady, one intervals, and the offer does not call them easy', (t => /one steady, one intervals/.test(t) && /Want me to add two cardio days to your week\?/.test(t))(cardioDaysTurn(noSport, HIS)))
check('each line of the answer is its own paragraph (the chat draws one line break as a space)', prose(turn).split('\n\n').length === answer.length + 1, prose(turn))
check('five classes: one easy day', /one cardio day a week/.test(cardioDaysTurn(thai5, HIS)) && chipsOf(cardioDaysTurn(thai5, HIS))[0] === '1 cardio day (recommended)')
check('a goal that is not fat loss, no fat words: no fat-loss line', !/calorie target/.test(cardioDaysTurn(profile(5, { fitness_goal: 'hypertrophy' as never }), 'How much cardio should I do?')))
check('a health condition keeps the effort comfortable, said', /comfortable/.test(cardioDaysTurn(profile(5, { health_conditions: ['high_blood_pressure'] as never }), HIS)))
check('no room for a cardio day: said, and nothing offered', (t => !/QUICK_REPLIES/.test(t) && !/Want me to/.test(t) && /lifting keeps at least two/.test(t))(cardioDaysTurn(profile(2), HIS)))

console.log('\n4. An existing count is said; a change only when the recommendation differs')
const haveTwo = cardioDaysTurn({ ...thai3, cardio_days_per_week: 2 } as never, HIS)
check('already the recommended count: said, nothing offered', /already have two cardio days a week, which is what I'd recommend/.test(haveTwo) && !/QUICK_REPLIES/.test(haveTwo), haveTwo)
const haveOne = cardioDaysTurn({ ...thai3, cardio_days_per_week: 1 } as never, HIS)
check('a different count: said, and the change offered', /You have one cardio day a week now\. Want me to change it to two\?/.test(haveOne) && chipsOf(haveOne)[0] === '2 cardio days (recommended)', haveOne)
check('...and the count he has is not offered back', !chipsOf(haveOne).includes('1 cardio day'), chipsOf(haveOne))

console.log('\n5. A bare request is asked, with the recommendation marked')
const bare = cardioDaysTurn(thai3, 'I want more cardio days')
check('a request is not a question', !asksHowOrWhat('I want more cardio days') && !asksHowOrWhat('Can you set my cardio days?'))
check('asked how many, recommending two', /^How many cardio days a week\? For your week I'd recommend two\./.test(bare), bare)
check('...with the recommended button first', chipsOf(bare)[0] === '2 cardio days (recommended)', chipsOf(bare))

console.log('\n6. The buttons read back as his number; Profile marks the same number; the coach is told it')
check('a button reads back as its count', readCardioDaysChip('2 cardio days (recommended)') === 2 && readCardioDaysChip('1 cardio day') === 1 && readCardioDaysChip('3 cardio days') === 3)
check('anything else is not a button', readCardioDaysChip('two cardio days please') === null && readCardioDaysChip('Not now') === null && readCardioDaysChip('5 cardio days') === null)
check('every button the offer shows reads back', cardioDaysChips(recommendCardioDays(noSport)).filter(c => c !== 'Not now').every(c => readCardioDaysChip(c) !== null))
check('the chip for a count names it', cardioDaysChip(2, 2) === '2 cardio days (recommended)' && cardioDaysChip(1, 2) === '1 cardio day')
const opts = cardioDaysPickerOptions(recommendCardioDays(thai3).recommended)
check('Profile marks the recommended count, and only it', opts.filter(o => /recommended/.test(o.label)).map(o => o.value).join() === '2' && opts.map(o => o.value).join() === '0,1,2,3', opts)
check('the coach\'s line carries the same number', /recommends 2 for this week/.test(cardioDaysContextLine(thai3)) && /3 sport sessions/.test(cardioDaysContextLine(thai3)))
check('...the number after the lifting floor, not the band (three training days: one)', /recommends 1 for this week/.test(cardioDaysContextLine(profile(3))), cardioDaysContextLine(profile(3)))

console.log('\n7. Wiring (source)')
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
const branch = chat.slice(chat.indexOf("if (kind === 'propose_cardio_days')"), chat.indexOf("if (kind === 'propose_cardio_days')") + 2500)
check('the chat\'s cardio-days branch answers a number that is not his with the advice turn', /if \(asked === null \|\| !heSaidIt \|\| counts\.length > 1\) return \{ refusal: cardioDaysTurn\(profile, userSaid\) \}/.test(branch))
check('...and never refuses with the bare question', !/refusal: CARDIO_DAYS_REFUSALS\.count\b/.test(branch))
check('...and an unreadable count from the planner becomes the advice turn too', /plan\.reason === CARDIO_DAYS_REFUSALS\.count \? cardioDaysTurn\(profile, userSaid\)/.test(branch))
check('a tapped button builds the card from the count it names, only a button the last coach turn showed', /extractQuickReplies\(lastCoach\.content\)\]\.includes\(userText\)\s*\?\s*readCardioDaysChip\(userText\)/.test(chat) && /cardioChip !== null\s*\?\s*\{ reply: '', proposal: \{ kind: 'propose_cardio_days', rawArgs: \{ days: cardioChip \} \} \}/.test(chat))
check('the coach is sent the recommendation', /cardio_days_line: cardioDaysContextLine\(profile\)/.test(chat))
const coach = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
check('the coach\'s profile shows the line when it is sent', /\$\{typeof context\.cardio_days_line === 'string' && context\.cardio_days_line \? `- \$\{context\.cardio_days_line\}\\n` : ''\}/.test(coach))
check('the coach is told to answer first, from the app\'s number, the talk test, then offer', /IS ANSWERED BEFORE ANYTHING IS ASKED/.test(coach) && /from the "Cardio days" line in the profile below/.test(coach) && /Never call propose_cardio_days with a number they did not say/.test(coach))
check('the tool never takes a number the coach recommends', /never one you recommend: a question about how much cardio to do is answered in text first/.test(coach))
check('no exam question in the prompt', !coach.includes(HIS) && !/improve my cardio for muay thai/i.test(coach))
const prof = strip(readFileSync('src/components/ProfileScreen.tsx', 'utf8'))
check('Profile\'s picker uses the same recommendation', /options=\{cardioDaysPickerOptions\(recommendCardioDays\(profile\)\.recommended\)\}/.test(prof))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
