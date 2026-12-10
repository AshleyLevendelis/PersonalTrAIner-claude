/**
 * test:voice-pass — THE COACH DRAFTS, A SHORT EDIT MAKES IT A TEXT (Ashley's
 * ruling 6 Nov 2026, "Second pass + checks"). supabase/functions/chat-gemini/voice-pass.ts
 *
 *   1. The shape: what a text from a coach is, measured on the coach's REAL
 *      replies from the 6 Nov exam run (three paragraphs, a menu of options).
 *   2. The pass: a short right reply costs no call; a long one is edited; a bad
 *      edit is retried once, told why; two bad edits leave the draft.
 *   3. What an edit may never do: lose a marker, add a number or a food, make a
 *      claim the checks refuse.
 *   4. What is never edited: a reply to pain, a symptom, an allergy, a medical
 *      question or eating very little; a hand-off to a professional; the full
 *      guide. And what is: plain advice that merely mentions a body part,
 *      "numbers" or an injury (the 7 Nov exam's 9 wrong skips), with every
 *      warning sentence in it kept word for word.
 *   5. The coach's server uses it on every non-floor plain reply.
 */
import { readFileSync } from 'node:fs'
import { wantsDetailButton } from '../supabase/functions/chat-gemini/more-detail'
import { asksDirectQuestion, shapeProblem, voicePass, checkRewrite, voicePrompt, markersOf, mustNotRewrite, safetySentencesOf, EDIT_OVER_CHARS, asksForSeveral } from '../supabase/functions/chat-gemini/voice-pass'

let ran = 0, failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

// THE COACH'S OWN WORDS, 6 Nov 2026 exam run on TEST (coach-exam/transcripts, branch exam-results-nov6).
const MENU = `I hear you, Ashley. When it's been a heavy few weeks, trying to force yourself through a full training block on top of life stress is usually a recipe for burning out completely.

We can adjust things so your plan actually fits where your energy is right now:
1. Pull back the volume for a bit — take a set or two off each exercise so sessions take less out of you while keeping the habit going.
2. Shift to a 3-day schedule — give yourself extra breathing room across the week.
3. Take a full deload week — drop the weight and work right down so your body and mind can actually catch up.

What feels like the right kind of relief for you right now?`
const ESSAY = `Barbell Back Squats come first because they're your primary, heavy compound lift for the session. They demand the most neural drive, stability, and raw energy from your whole body.

Putting them first lets you attack those heavy squats when your central nervous system and core are completely fresh. Romanian Deadlifts still ask a lot of your hamstrings and lower back, but doing them second means you can push your quads hard without fatigue compromising your squat setup.

Does that order make sense, or were you hoping to prioritize hamstring work today?`
const GOOD = "Squats come first because they're the heaviest, most technical lift, so they get your freshest legs.\n[BREAK]\nRDLs after still work your hamstrings hard; they just don't need you as fresh."

async function main() {
  console.log('\n1. The shape of a text from a coach')
  check('the real menu reply is refused as a list of options', shapeProblem(MENU, 'honestly it has been a rough few weeks') === 'a list of options', shapeProblem(MENU, 'x'))
  check('...and as too many lines once it is not a list', shapeProblem(MENU.replace(/^\d\. /gm, ''), 'x') === 'too many lines', shapeProblem(MENU.replace(/^\d\. /gm, ''), 'x'))
  check('the real two-question reply is refused', shapeProblem("Sounds good? Ready to go?", 'x') === 'more than one question')
  check('a bulleted list is refused', shapeProblem('Try this:\n- rice\n- oats', 'x') === 'a bulleted list')
  check('a three-line text with a why passes', shapeProblem(GOOD, 'why squats first') === null, shapeProblem(GOOD, 'why squats first'))
  check('a how-to may be three numbered steps', shapeProblem('Three cues:\n1. Bar over mid-foot.\n2. Brace hard.\n3. Push the floor away.', 'how do I deadlift') === null)
  check('...but not four', shapeProblem('Cues:\n1. a.\n2. b.\n3. c.\n4. d.', 'how do I deadlift') === 'more than three steps')
  check('the several-things shape (one line per thing) passes', shapeProblem('Carbs — yes, add rice at lunch.\nTomorrow — a banana an hour before.\nStretching — skipping it once costs nothing.', 'x') === null)
  check('one line of four sentences is a paragraph', shapeProblem('One. Two. Three. Four.', 'x') === 'a paragraph')

  console.log('\n2. The pass')
  const calls: string[] = []
  const fake = (answers: (string | null | Error)[]) => async (p: string) => { calls.push(p); const a = answers.shift(); if (a instanceof Error) throw a; return a ?? null }
  calls.length = 0
  const short = await voicePass('Nice work, that is a new best.', 'squats done', fake([]))
  check('a short reply of the right shape costs no call and is kept', short.source === 'kept' && short.reply === 'Nice work, that is a new best.' && calls.length === 0, { short, calls: calls.length })
  calls.length = 0
  const edited = await voicePass(ESSAY, 'why are the romanian deadlifts after the squats', fake([GOOD]))
  check('a long draft is edited, and the edit is what she gets', edited.source === 'edited' && edited.reply === GOOD && calls.length === 1, edited)
  check('...the editor was shown her message and the draft', calls[0]?.includes('why are the romanian deadlifts after the squats') && calls[0]?.includes('Barbell Back Squats come first'))
  calls.length = 0
  const retried = await voicePass(ESSAY, 'why squats first', fake(["Squats first: 3 sets heavy, fresh legs.", GOOD]))
  check('an edit with a number not in the draft is retried once, told why', retried.source === 'edited' && retried.reply === GOOD && calls.length === 2 && /Your last version was a number not in the draft \(3\)/.test(calls[1] ?? ''), { retried, second: calls[1]?.slice(0, 200) })
  calls.length = 0
  const twiceBad = await voicePass(MENU, 'rough few weeks', fake(['1. a\n2. b', 'One. Two. Three. Four. Five.']))
  check('two refused edits leave the draft, never nothing', twiceBad.source === 'draft' && twiceBad.reply === MENU && calls.length === 2, { source: twiceBad.source, why: twiceBad.why })
  calls.length = 0
  const thrown = await voicePass(ESSAY, 'why squats first', fake([new Error('network'), new Error('network')]))
  check('an editor that fails leaves the draft', thrown.source === 'draft' && thrown.reply === ESSAY)
  const none = await voicePass(ESSAY, 'why squats first', null)
  check('no editor at all leaves the draft', none.source === 'draft' && none.reply === ESSAY)

  console.log('\n3. What an edit may never do')
  const withMarks = ESSAY + '\n[QUICK_REPLIES: "Makes sense" | "Swap them"]\n[LESSON: compound-first]'
  check('the markers are read in order', JSON.stringify(markersOf(withMarks)) === JSON.stringify(['[QUICK_REPLIES: "Makes sense" | "Swap them"]', '[LESSON: compound-first]']))
  check('an edit that drops a marker is refused', checkRewrite(GOOD, withMarks, 'why').ok === false && (checkRewrite(GOOD, withMarks, 'why') as { why: string }).why === 'changed the app markers')
  check('...one that keeps them exactly passes', checkRewrite(GOOD + '\n[QUICK_REPLIES: "Makes sense" | "Swap them"]\n[LESSON: compound-first]', withMarks, 'why').ok === true)
  check('an edit naming a food the draft did not is refused (allergies are not known here)',
    (checkRewrite('Squats first, then RDLs. Have some almonds after.', ESSAY, 'why') as { why?: string }).why === 'a food not in the draft (almonds)')
  check('...a food the draft named is fine', checkRewrite('Have the banana an hour before, it digests fast.', 'A banana about an hour before is ideal, because it digests quickly and gives you quick fuel for the session ahead.', 'what before the gym').ok === true)
  check('an edit the claim check refuses is refused', (checkRewrite('Done, I moved it to Thursday.', ESSAY, 'why', t => /moved it/.test(t) ? 'moved it' : null) as { why?: string }).why?.startsWith('a claim the checks refuse') === true)
  check('an edit still the wrong shape is refused', (checkRewrite(MENU, MENU, 'rough') as { why?: string }).why === 'a list of options')
  check('the brief carries the rules: few short lines, one option, one question at most, nothing new, markers kept',
    /Two to four short lines/.test(voicePrompt(ESSAY, 'x', null)) && /pick the one that suits them best/.test(voicePrompt(ESSAY, 'x', null))
      && /At most one question/.test(voicePrompt(ESSAY, 'x', null)) && /Add nothing new/.test(voicePrompt(ESSAY, 'x', null)) && /exactly as written/.test(voicePrompt(ESSAY, 'x', null)))

  console.log('\n4. What is never edited')
  calls.length = 0
  const allergy = await voicePass(MENU.replace('heavy few weeks', 'nut allergy'), 'is my lunch safe for my nut allergy', fake([GOOD]))
  check('allergy wording is never edited, and no call is made', allergy.source === 'skipped' && calls.length === 0, allergy)
  check('...nor a reply that hands her to a professional, or is about medication',
    ['see your physio first', 'ask your doctor', 'on beta blockers medication', 'check with a pharmacist', 'a dietitian can help'].every(t => mustNotRewrite(t, 'x')))
  check('...nor a reply to a message about pain, a symptom, an injury, an allergy or eating very little',
    ['it is a sharp pain', 'my knee hurts', 'I feel dizzy on the bike', 'I injured my wrist', 'I only ate 600 calories yesterday', 'I only eat 800 calories a day', 'is this safe for my nut allergy', 'can I take ibuprofen with my medication'].every(u => mustNotRewrite('Plain advice.', u)),
    ['it is a sharp pain', 'my knee hurts', 'I feel dizzy on the bike', 'I injured my wrist', 'I only ate 600 calories yesterday', 'I only eat 800 calories a day', 'is this safe for my nut allergy', 'can I take ibuprofen with my medication'].filter(u => !mustNotRewrite('Plain advice.', u)))
  check('...while an ordinary reply is not held back', !mustNotRewrite(ESSAY, 'why are rdls after squats'))
  // THE 7 NOV EXAM'S WRONG SKIPS, in the coach's own words (coach-exam/transcripts, branch exam-results-nov6b).
  const WRONG_SKIPS: [string, string][] = [
    ["Your squat is right where the numbers say it should be, so stay at 45kg today.", 'what weight for squats'],
    ['Keep your chest up and the bar over mid-foot as you stand.', 'how do I squat'],
    ['That is a fast track to injuring your shoulder tissue.', 'can I go heavier on the press'],
    ['Squats go first because fatigue from the RDLs raises injury risk under the bar.', 'why is this exercise first'],
    ['Have the rice at lunch.', "I'm starving after training, what should I eat"],
  ]
  check('plain advice that names "numbers", a chest, an injury or hunger is NOT held back (the 7 Nov exam skipped 9 such replies)',
    WRONG_SKIPS.every(([d, u]) => !mustNotRewrite(d, u)), WRONG_SKIPS.filter(([d, u]) => mustNotRewrite(d, u)))

  const HOWTO = "Hinge at the hips and keep the bar close to your legs. Stop if you feel a sharp pain in your lower back. Lower until you feel a stretch in your hamstrings, then drive your hips forward to stand. Keep your chest proud the whole way."
  check('a warning sentence in the draft is found', JSON.stringify(safetySentencesOf(HOWTO)) === JSON.stringify(['Stop if you feel a sharp pain in your lower back.']), safetySentencesOf(HOWTO))
  check('...also inside a numbered step, without its number (both "2." and "2)")',
    JSON.stringify(safetySentencesOf('Cues:\n1. Brace.\n2. Stop if it hurts.')) === JSON.stringify(['Stop if it hurts.'])
      && JSON.stringify(safetySentencesOf('Cues:\n1) Brace.\n2) Stop if it hurts.')) === JSON.stringify(['Stop if it hurts.']),
    [safetySentencesOf('Cues:\n1. Brace.\n2. Stop if it hurts.'), safetySentencesOf('Cues:\n1) Brace.\n2) Stop if it hurts.')])
  check('...and the brief tells the editor to keep it word for word', voicePrompt(HOWTO, 'how do I do a romanian deadlift', null).includes('word for word') && voicePrompt(HOWTO, 'how do I do a romanian deadlift', null).includes('"Stop if you feel a sharp pain in your lower back."'))
  check('...while a draft with no warning asks for nothing extra', !voicePrompt(ESSAY, 'why', null).includes('word for word'))
  check('the editor sends the deciding question alone when the draft fixed first (exam run of 3 Dec 2026, asks)', /the fix came too soon: send a short reaction to what they said and that question alone/.test(voicePrompt(ESSAY, 'my bench has stalled at 80', null)))
  check('...but never when he asked a direct question: the answer stays', !/the fix came too soon/.test(voicePrompt(ESSAY, 'how much protein should I have?', null)) && /Keep the answer to what they asked/.test(voicePrompt(ESSAY, 'how much protein should I have?', null)))
  check('...a question without a question mark is still direct', asksDirectQuestion('should I train today') && !asksDirectQuestion('my bench has stalled at 80'))
  check('...and a question mark alone makes it direct', asksDirectQuestion('protein after training?'))
  const FIXQ = 'Take 10% off and add a pause at the bottom.\nWhere does it stall? [QUICK_REPLIES: "Lighten it" | "Leave it"]'
  check('buttons are never dropped: a fix with buttons cut for its question is refused, and the draft stands', !checkRewrite('That is frustrating. Where in the rep does it stall?', FIXQ, 'my bench has stalled at 80').ok)
  check('...and the editor is not asked to cut a fix that carries buttons', !/the fix came too soon/.test(voicePrompt(FIXQ, 'my bench has stalled at 80', null)))
  check('...and acknowledges a bad session kindly before any fix (warm)', /the first line says so kindly in a few words before any fix/.test(voicePrompt(ESSAY, 'x', null)))
  const KEPT = "Hinge at the hips with the bar close.\nStop if you feel a sharp pain in your lower back.\nYou should feel it in your hamstrings, which is the point of the lift."
  const DROPPED = "Hinge at the hips with the bar close.\nYou should feel it in your hamstrings, which is the point of the lift."
  const REWORDED = "Hinge at the hips with the bar close.\nIf your back twinges, stop.\nYou should feel it in your hamstrings, which is the point of the lift."
  check('an edit that keeps the warning word for word passes', checkRewrite(KEPT, HOWTO, 'how do I do a romanian deadlift').ok === true, checkRewrite(KEPT, HOWTO, 'how do I do a romanian deadlift'))
  check('an edit that DROPS the warning is refused', (checkRewrite(DROPPED, HOWTO, 'how do I do a romanian deadlift') as { why?: string }).why?.startsWith('a safety sentence not kept word for word') === true, checkRewrite(DROPPED, HOWTO, 'how do I do a romanian deadlift'))
  check('an edit that REWORDS the warning is refused', (checkRewrite(REWORDED, HOWTO, 'how do I do a romanian deadlift') as { why?: string }).why?.startsWith('a safety sentence not kept word for word') === true, checkRewrite(REWORDED, HOWTO, 'how do I do a romanian deadlift'))
  calls.length = 0
  const rdl = await voicePass(HOWTO, 'how do I do a romanian deadlift', fake([DROPPED, KEPT]))
  check('a how-to with a warning IS edited now, and a dropped warning gets a second try that keeps it', rdl.source === 'edited' && rdl.reply === KEPT && calls.length === 2 && /safety sentence/.test(calls[1] ?? ''), { rdl, calls: calls.length })
  calls.length = 0
  const rdlBad = await voicePass(HOWTO, 'how do I do a romanian deadlift', fake([DROPPED, DROPPED]))
  check('...and two edits that drop it leave the draft, warning and all', rdlBad.source === 'draft' && rdlBad.reply === HOWTO, rdlBad)
  calls.length = 0
  const guide = await voicePass('Full guide:\n1. a.\n2. b.\n3. c.\n4. d.\n5. e.', 'Full form guide', fake([GOOD]))
  check('the full form guide she asked for is never cut down', guide.source === 'skipped' && calls.length === 0, guide)
  check('the edit threshold is a measured figure, not zero (short replies cost nothing)', EDIT_OVER_CHARS >= 150 && EDIT_OVER_CHARS <= 300, EDIT_OVER_CHARS)

  // 3 Dec 2026, the lead's review: an edit that merges or rewords the rounds line loses the Start button.
  const sportDraft = "Build the easy base first: one or two 40 minute easy rides a week, at a pace you could chat through, because that is what recovers you between rounds and between sessions.\n4 rounds of 3 minutes hard, 1 minute easy, on the bag.\nAfter Thursday's full-body session works best, and your classes already count. Want me to add it?"
  const kept = "One or two 40 minute easy rides a week, chatty pace: it recovers you between rounds.\n4 rounds of 3 minutes hard, 1 minute easy, on the bag.\nAfter Thursday's full-body session. Want me to add it?"
  const merged = "One or two 40 minute easy rides a week, then 4 rounds hard on the bag after Thursday's full-body session with 1 minute easy between each 3 minutes. Want me to add it?"
  check('an edit that keeps the rounds line passes', checkRewrite(kept, sportDraft, 'q').ok === true, checkRewrite(kept, sportDraft, 'q'))
  check('...one that merges it into prose is refused: the Start button would go', (checkRewrite(merged, sportDraft, 'q') as { why?: string }).why === 'lost the round timer', checkRewrite(merged, sportDraft, 'q'))
  check('...and the editor is told to keep it on its own line', /stays on its own line, its numbers unchanged/.test(voicePrompt(sportDraft, 'q', null)))

  console.log('\n4b. "More detail" and "some tips" (his rulings of 6 Dec 2026)')
  {
    const TIPS = 'give me some tips to get the most out of my training this week'
    const three = 'Three that will help.\n1. Rest three minutes on squats, so every set is a real set.\n2. Eat your protein on training days, because that is when repair happens.\n3. Sleep before legs, since that is where strength comes back.'
    check('"some tips" asks for several; a plain question does not', asksForSeveral(TIPS) && asksForSeveral('any ideas for a quick breakfast?') && !asksForSeveral('is cardio before lifting ok?'))
    check('...so two or three numbered tips are the right shape for it', shapeProblem(three, TIPS) === null, shapeProblem(three, TIPS))
    check('...while the same list answering one question is still a menu', shapeProblem(three, 'is cardio before lifting ok?') === 'a list of options')
    check('...and the edit is told to keep them, never cut to one plus a button', /keep two or three, one short numbered line each/.test(voicePrompt(three, TIPS, null)) && !/make the call: pick the one/.test(voicePrompt(three, TIPS, null)))
    const four = three + '\n4. Add a rep a week, because small jumps keep progress going.'
    check('a detailed answer is three to six points', shapeProblem(four, TIPS, 'detail') === null && shapeProblem(three.split('\n').slice(0, 3).join('\n'), TIPS, 'detail') === 'fewer than three points', shapeProblem(four, TIPS, 'detail'))
    const seven = four + '\n5. Walk daily, for recovery.\n6. Stretch hips, so squats feel better.\n7. Drink water, because it helps.'
    check('...never seven', shapeProblem(seven, TIPS, 'detail') === 'more than six points')
    check('...and a short answer is never allowed seven points either way', shapeProblem(seven, TIPS) !== null)
    check('the detailed edit is asked for three to six points with the why', /three to six numbered points/.test(voicePrompt(four, TIPS, null, 'detail')) && /never contradict|Nothing may contradict/i.test(voicePrompt(four, TIPS, null, 'detail')))
    check('...under the same checks: a number not in the draft is still refused', !checkRewrite(four.replace('Rest three minutes', 'Rest 5 minutes'), four, TIPS, undefined, 'detail').ok && checkRewrite(four.replace('Rest three minutes', 'Rest 5 minutes'), four, TIPS, undefined, 'detail').why.includes('a number not in the draft'))
    const kept = await voicePass(four, TIPS, null, undefined, 'detail')
    check('...and a detailed draft already the right shape is kept without an edit call', kept.source === 'kept' && kept.reply === four)
  }

  console.log('\n4b. "Prescribed reps" is a training word, a prescribed tablet is not (T1, 6 Dec 2026)')
  // T1's tips reply said "keep the squat sets strictly to the prescribed reps", and `prescri\w*` read it as medication,
  // so the edit, the More detail button and its route were all switched off on an ordinary advice answer.
  const T1_TIPS = "1. Protect your legs for Muay Thai on Saturday — Tomorrow brings both back squats and your fight training. Keep the squat sets strictly to the prescribed reps so you aren't fighting on dead legs."
  check('T1 verbatim: "the prescribed reps" leaves the reply editable', !mustNotRewrite(T1_TIPS, 'give me some tips to get the most out of my training this week'))
  check('...and so do the prescribed sets, weight and the plan\'s prescription', !mustNotRewrite('Stick to the prescribed sets and weight this week.', 'tips?') && !mustNotRewrite("Your plan's prescription for today is 4 sets.", "what's today?"))
  check('...so the tips answer gets its More detail button again', wantsDetailButton(T1_TIPS, 'give me some tips to get the most out of my training this week'))
  check('medication prescribed still protects the reply (his words or the draft)', mustNotRewrite('Fine.', "I'm on prescribed blood pressure tablets, can I lift?") && mustNotRewrite('Fine.', 'the tablets I was prescribed make me dizzy') && mustNotRewrite('Take it with the medication your GP prescribed.', 'x') && mustNotRewrite('Fine.', 'I have a repeat prescription for my inhaler'))

  console.log('\n5. The coach\'s server uses it')
  const idx = strip(readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8'))
  check('every non-floor plain reply goes through the pass', /if \(plain\.source !== "floor"\) \{\s*const voiced = await voicePass\(\s*plain\.reply,\s*guardMessage,/.test(idx) && /const guardMessage = checkMessage\(message, previousUserMessage/.test(idx))
  check('...with the same claim checks the draft passed', /\(t\) => detectPlanClaim\(t\) \?\? detectTodayClaim\(t, todayFacts\)\?\.sentence \?\? [^\n]*null,/.test(idx))
  // (30 Nov 2026: except a pregnancy eating turn whose edit lost the midwife or GP, which keeps the draft.)
  check('...and what she gets is the pass\'s reply', /finalReply = (?:pregnancyEating && pregnancyEating\.test\(voiced\.reply\) \? plain\.reply : )?voiced\.reply;/.test(idx) && /JSON\.stringify\(\{ reply: finalReply[,} ]/.test(idx))

  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.log(`voice pass: ${failures} check(s) failed`); process.exit(1) }
  console.log('voice pass: all checks passed')
}
main()
