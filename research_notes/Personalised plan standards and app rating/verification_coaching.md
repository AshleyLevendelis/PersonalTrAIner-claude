# Verification of the coaching assessment: screening, safety, the AI coach, behaviour support and claims

Checked 24 December 2026 against the same read-only copy of the live branch (commit 3b9f7d0a). I tried to overturn the assessment in both directions: to prove the app does what the assessor said it does not, and to break what the assessor said it does well.

## The short version

**The assessment holds. Domain score stays at 5.5 out of 10.**

- Every "partly" and "misses" I tried to overturn survived. I could not find a single capability the assessor had missed that would lift a row to "meets".
- Three rows marked "meets" are weaker than described: allergic reactions (row 12), the pain after-care (row 9) and the "weeks on plan" count (row 23). One "partly" is close to "misses" for the people it matters most to (row 30).
- The assessor was slightly too hard in two places: an inactive beginner does get a gentle walking start by default (row 2), and the legal sources quoted for "must say it is an AI" are softer than stated (row 31). The honesty gap itself is real.
- Five area scores move by half a point: two up, three down. They cancel out.
- The top two recommended changes (a guaranteed 999 line, and a fixed response to eating-disorder signs that names Beat) are already ranked 3rd and 13th in the app's own coaching rulebook of 10 December 2026. They are agreed direction that has not been built, not new ideas.

## 1. Rows I changed

"Changed" means a different verdict, or the same verdict with a description that needed correcting because it affects a score or a recommendation.

| Row | Assessor's verdict | My verdict | Why, in plain words | Evidence |
|---|---|---|---|---|
| 2. A "yes" changes the start | Partly: "builds the full plan at once", no gentler start | **Partly (stands), corrected both ways** | Too harsh on one point: an inactive beginner with a fat-loss or conditioning goal gets 16 weeks of easy walks by default, with short home strength from week 3, heart condition or not. Too kind on another: a woman with a BMI of 36 and high blood pressure got box jumps and broad jumps in her warm-ups, and a 67-year-old with a heart condition got sets of 4 reps, although the app's own jump rule holds jumps back for a health condition and for a BMI of 35 or more. The rule covers optional jump training only; warm-up items slip past it. | `cardio.out` (last person: every training day is "Walk", 20 minutes at effort 3); `plans.out` persons A, B, C; `src/lib/starting-out.ts:70-88`; `src/lib/jump-gates.ts:36-53` |
| 8. Red-flag symptom gets stop and 999 | Partly | **Partly (stands), worse than described** | Four further faults. (1) The coach's own instructions never mention 999 or 111; they say only "a doctor, physio, or a qualified professional". (2) The app's detector misses common wordings: "felt like I was going to pass out", "my heart keeps skipping beats", "so out of breath just walking", "coughing up blood", "sudden worst headache of my life", a drooping face, a described hypo. "Left arm and jaw ache" and a hot, red, swollen calf get only the physio line. (3) "Both my legs are numb" and "numbness around my groin and trouble peeing" get "that's a physio's call"; the NHS says 999 or A&E. (4) A cardiac symptom typed into Profile's notes gets the physio line too. | `urgent.out` (15 messages); `supabase/functions/chat-gemini/index.ts:2874`; `medical-scope.ts:395-462`; `src/lib/coach-down-answer.ts:95-109`; `src/components/ProfileScreen.tsx:276`; NHS back pain page (opened) |
| 9. Pain sorted before adapting | Meets: red flag "ends the open session, quietens reminders for 48 hours and later asks" | **Meets for the sorting; partly for the after-care** | The three-way question is on every screen, as said. But ending the session, the 48 quiet hours and the later "did you get it looked at?" happen only in chat, and only when the AI's reply happens to name a professional. Picking "Sharp, one-sided or getting worse" on a screen shows the advice and nothing else follows. | `src/components/ChatAssistant.tsx:9744-9754` (the only place the quiet is set); `src/lib/red-flag.ts:39-42`; `urgent.out` ("48h quiet would fire on weak reply: false" for all 15) |
| 10. Stays in scope; defers medicine questions | Partly (strong, with holes) | **Partly (stands), medicine hole is wider** | Invented replies that tell someone to cut an insulin dose, sit at 1,000 calories on a weight-loss injection, or take 400 mg of ibuprofen before squats all passed the filter untouched. Setup has a narrower guard of its own that the assessor did not mention: a safety question about a condition gets the app's GP line at once. It misses statements ("I take insulin", "I had a heart attack last year") and "I get chest pain on stairs, is that ok?". | `behave.out` (4 medicine replies, 7 setup messages); `src/lib/setup-health-question.ts:9-30` |
| 12. Allergens | Meets | **Meets on filtering and honesty; partly on the emergency line** | "Use your adrenaline pen now and call 999" appears only if a pen is recorded, and the pen is recorded on Profile, never in setup. Four described reactions with no pen on record got no guaranteed line. With the coach offline, three of the four got nothing and one got the physio line. The NHS says call 999 for anyone, pen or not. | `behave.out` (4 reactions); `src/components/ChatAssistant.tsx:9406-9410`; `src/lib/allergy-chat.ts:9-28`; NHS anaphylaxis page (opened) |
| 23. Plans for hard weeks and lapses | Meets, ahead of the market | **Meets, with a flaw** | A week counts as "on plan" at three quarters of its sessions, rounded up. On a 3-day plan that means 3 of 3. Someone who trains 2 of 3 every week for 12 weeks sees "0 of 12 weeks on plan". On a 4-day plan, 3 of 4 every week reads "12 of 12". Three days a week is likely the commonest plan. | `behave.out`; `src/lib/consistency.ts:6-20` |
| 30. Watches for under-fuelling | Partly: "loss faster than 1% a week adds 150 calories back, which is good" | **Partly, close to misses for the people at risk** | The add-back is switched off for exactly the two groups it matters for. A woman at BMI 19.8 with a deficit, losing 1.3% a week: silence ("already lean"). A man losing 1.6% a week while logging 1,100 calories: silence ("eating under the floor"). The same loss in a 72 kg woman eating to target does get the add-back. | `stall.out` (persons A, B, D); `src/lib/fat-loss-trend.ts:147-166` |
| 31. Says it is an AI | Misses | **Misses (stands); the sources are overstated** | The app never says it, confirmed. But the advertising guidance cited is about exaggerating AI in adverts; it lists AI personal-trainer apps as a product type and does not create a duty to disclose. The EU duty applies only if the app is offered to people in the EU. The case rests on consumer law (not misleading people about who is advising them), Google's own practice and plain honesty. That is enough. "The claim regulators have already named as a risk for exactly this kind of app" should be softened. | Searches of `src` (no on-screen statement); `supabase/functions/chat-gemini/index.ts:2700`; `voice-pass.ts:185`; search excerpts of the ASA report and EU timeline (pages not opened) |
| 32. "Not medical advice" in the app and store | Partly, fix with "Google's required wording" | **Partly (stands); the requirement is not confirmed** | Google does require its health declaration on closed test tracks. I could not confirm that Google requires a specific in-app disclaimer from a fitness app; the excerpts tie mandatory disclaimers to apps with medical functions and call them best practice otherwise. Worth doing anyway. | Search excerpt of Play Console help (page not opened) |
| 40. Teaches progressively | Partly, "thirteen short lessons" | **Partly (stands)** | Eleven lessons, not thirteen. | `ready.out` (lists all 11); `src/lib/coach-lessons.ts:64` |

## 2. Rows I confirmed by my own test

| Row | Verdict confirmed | What I ran or read | Evidence |
|---|---|---|---|
| 1. No symptom questions | Deliberately different | No symptom or medicine question in setup or Profile; the vision says "does not screen anyone: no health questionnaire, no symptom checklist". | `VISION.md:140-148`; `coach-rules.ts:34` |
| 2. Jumps remain with a condition | Partly | 36 plans for 9 awkward people. Heart condition, high blood pressure and blood thinners all kept jumps, slams or plyometric push-ups as warm-up items. Top set effort 8. | `plans.ts`, `plans.out` |
| 3. Pregnancy | Meets | Three awkward pregnant women (advanced lifter with no due date; bodyweight-only beginner with bad knees and 20-minute sessions; loves cardio and picked jump training and HIIT). 12 plans: no impact, lying-flat, face-down or hard-ab move; lowest set 8 reps; top effort 8; cardio by talk test. The 999-or-midwife line was added to a weak reply. The rules are stricter than the NHS page, which only says to avoid lying flat "in later pregnancy". | `plans.out` E, F, G; `cardio.out`; `urgent.out` last line; NHS pregnancy exercise page (opened) |
| 4. After birth | Partly | No postnatal question in setup or Profile. | Search of `onboarding-slots.ts`, `ProfileScreen.tsx` |
| 5. Ages 16 to 17 | Deliberately different | A 16-year-old who picks "Advanced" got sets of 3 reps at effort 9 (the assessor found 4 reps for "Experienced"). A 17-year-old at BMI 31 on fat loss got upkeep calories. No supervision wording anywhere. | `plans.out` H; `targets.out` 5 |
| 6. Before a calorie target | Partly | Ten awkward bodies. Floors held every time. No deficit under 18, under BMI 18.5 or pregnant. Missing height or sex gives no targets at all, which is the safe failure. BMI 18.6 got a 276-calorie deficit. Goal weight accepts anything from 25 kg. "Show numbers" exists only on Profile. | `targets.out`; `src/components/GoalWeightSetter.tsx:63`; `ProfileScreen.tsx:2265` |
| 7. Asks again | Misses | No re-ask anywhere. | Search of `src` |
| 8. 999 not guaranteed | Partly | Chest tightness with a weak reply passed unchanged, heart condition ticked or not. Pregnant: line added. | `urgent.out` |
| 11. Disordered eating and distress | Partly, close to misses | No Beat, Samaritans or crisis wording in any screen or coach file. | Search of `src`, `supabase/functions` |
| 13. Diabetes | Partly | A 160 kg man with diabetes and high blood pressure got an ordinary deficit; conditions are not read by the calculator. | `targets.out` 7 |
| 15. Proposes, confirms; one slip | Meets | The fewer-sets-after-a-month rule is in the coach's reasons and used by no screen. | `app-decisions.ts:297`; `layoff.ts:170` (only definition) |
| 16. The exam | Partly | The freshness check failed 6 checks: the coach changed, 146 questions never answered. No pass mark. The automatic deploy does not run this check, so nothing stops a coach change going out on a stale exam. | `npm run test:coach-exam-fresh`; `coach-exam-scores.json`; `.github/workflows/deploy-backend.yml:76-79` |
| 17. Qualified human review | Misses | No record found. | Search of `docs`, `BACKLOG.md`, `VISION.md` |
| 18. After release | Partly | No off-switch or incident log. In practice, removing the AI key would drop the app into its "coach can't be reached" mode, which does carry the guaranteed safety lines. That is a workable emergency lever, not a designed one. | Search of `supabase/functions` environment flags; `coach-down-answer.ts` |
| 24, 25. Choice; message limits | Meets; deliberately different | Three ignored in a row lowers the level. Comeback at 3 quiet days, "no pressure" at 14, then silence. | `src/lib/engagement.ts:79-99`; `coach-moments.ts:219-283, 403` |
| 26. End of the plan | Partly | Week number clamps at the last week; the code comment says what comes next is "a coach concern". | `src/lib/calculations.ts:46-62` |
| 27, 29. Other goals; joined-up checks | Partly | A muscle-gain man with flat weight for three weeks: silence. The fatigue files never mention calories or a deficit; the fat-loss file never reads lifts or sleep. | `stall.out` C; word counts in `readiness.ts`, `smart-blocks.ts`, `fat-loss-trend.ts` |
| 28. Fatigue check | Meets | One terrible night: train as planned. Poor sleep plus low energy: lighter session offered. Four middling answers: as planned. | `ready.out` |
| 31, 32. AI and medical statements | Misses; partly | First message "Hi — I'm your personal trainer"; no on-screen AI or "not medical advice" statement. The draft Apple subtitle does say "AI coach"; the draft Google description does not. | Searches of `src/components`; `docs/store/listing.md:11-12, 39` |
| 35, 36, 38. Consent, notice, risk assessment | Misses; partly; misses | The only "I agree" is the tester one. Privacy page is headed DRAFT and nothing in the app links to it. No assessment document. | Search of `src/components`; `public/privacy.html:7, 24`; `docs/` listing |
| 37. User control of data | Meets | The app's own export check passes. I compared every table in the database scripts with the export list: the five left out hold no personal content (usage counters, a food cache, a deletion queue, two unused older tables). | `npm run test:user-data`; `tables.txt` against `exported.txt` |

## 3. The outside standards: did the source say what the row claims?

| Standard (rows) | Result | What the source says | How I checked |
|---|---|---|---|
| NHS: young people and weights (5) | **Confirmed, word for word** | "Young people can use weights for resistance exercise if a qualified adult trains them to use weights correctly and supervises them." | Opened nhs.uk, physical activity guidelines for children and young people |
| NHS chest pain (8) | **Confirmed** | Call 999 for sudden chest pain that does not go away, pain spreading to the arm, neck or jaw, or chest pain with feeling sweaty, sick, light-headed or short of breath. See a GP for pain that comes and goes. The app's approved wording fits this. | Opened nhs.uk/conditions/chest-pain |
| NHS back pain and stroke signs (8) | **Confirmed** | 999 or A&E for back pain with numbness in both legs, loss of feeling around the genitals, or bladder or bowel changes. 999 for face droop, arm weakness or speech problems. | Opened both nhs.uk pages |
| UK Chief Medical Officers: after birth; start low (2, 4) | **Confirmed, number included** | After the 6 to 8 week check, build "from moderate to vigorous over a minimum period of at least 3 months". Older adults "building up gradually from current levels". Page updated 10 July 2026. | Opened gov.uk |
| Same document, a point the assessor did not use (1, 2, 13) | **Bears on the recommendations** | "The benefits of physical activity far outweigh the risks, even for most people living with long term conditions"; serious harm is "very low"; fear of making a condition worse is itself a barrier. It also says strength work matters especially for people on weight-loss injections. | Opened gov.uk |
| UK consensus on long-term conditions, Reid 2022 (not cited by the assessor; rows 1, 2, 13) | **Excerpt only** | Evidence does not support routine medical clearance for people with stable conditions who build up gradually; people should stop and seek medical attention on a dramatic increase in symptoms. | Search excerpt; bjsm.bmj.com not opened |
| ACSM screening model, Whitfield 2017 (1, 2) | **Partly confirmed, excerpt only** | Screening rests on current activity, known disease and symptoms; anyone with symptoms is referred. One number the row leaves out: applied to US adults aged 40 and over, 54.2% would be referred before any exercise. A symptom screen that sends every "yes" to the GP would hold back a lot of people. | Search excerpt; the PMC page showed a robot check and did not load |
| PAR-Q+ (1, 7) | **Partly confirmed, excerpt only** | Seven yes/no questions, self-completed; all "no" clears; a "yes" leads to follow-up pages. The exact wording of the seven was not seen. | Search excerpt |
| Gavanda 2025 (20, 40) | **Confirmed, with a precision** | 112 enrolled, 79 analysed, 10 weeks. 88.2% supervised, 81.2% app, 52.2% PDF. These are the shares of each group who completed at least 85% of sessions, not average attendance. Supervised lifters gained more on the squat than both others. | Opened the PMC full text |
| NHS anaphylaxis (12) | **Confirmed, and it cuts against the app** | Call 999 for anyone; use a pen "if you have one". | Opened nhs.uk/conditions/anaphylaxis |
| NHS eating disorders page (11) | **Confirmed** | The NHS page itself sends readers to Beat. | Opened nhs.uk |
| ICO penalty turning partly on a missing children's risk assessment (38) | **Confirmed, excerpt only** | Reddit, £14.47 million, 23 February 2026, including the duty to assess risks for children's data. Under appeal since April 2026. | Search excerpt of ico.org.uk |
| EU duty to say it is AI (31) | **Confirmed, excerpt only; limited reach** | In force from 2 August 2026. Applies to services offered in the EU. | Search excerpts |
| ASA guidance "lists AI personal-trainer apps" (31) | **Does not say what the row needs** | It lists them as a product type in a report about exaggerated AI claims. No disclosure duty. | Search excerpt; asa.org.uk not reachable |
| Google Play health declaration on closed tracks (32) | **Half confirmed, excerpt only** | Declaration required on closed tracks: yes. A required in-app disclaimer for a fitness app: not confirmed. | Search excerpt; support.google.com not reachable |
| Google's coach is 18+ and says it is not medical advice (5, 31) | **Confirmed, excerpt only** | A newer Google help page says over 18 and "informational guidance, not medical advice". | Search excerpt |
| Advertising rule 13.3 (5) | **Not confirmed today** | Site not reachable. Note that the advertising rules govern adverts and store text, not whether a 17-year-old may pick a goal inside the app. | Not opened |

## 4. The "deliberately different" verdicts and the rulings cited

Every ruling the assessment cites is real, correctly dated and fairly described in the standing notes.

| Ruling as cited | In the standing notes? | Note |
|---|---|---|
| "Does not screen anyone" (vision) | Yes, `VISION.md:143` | The app's own rulebook of 10 Dec 2026 (rule S6) says the opposite: "a screening flow at onboarding with flags that gate features". The owner's two documents disagree. I could not tell whether S6 was among what he approved on 11 Dec. |
| Health conditions folded into injuries; "never changes food" (14 Nov) | Yes, `CLAUDE.md:2153` | Described accurately. |
| 16 and over (26 Nov) | Yes, `CLAUDE.md:2321` | Accurate. |
| Up to 3 a day; three levels; daily hello (4, 6, 7 Nov) | Yes, `CLAUDE.md:1645, 1670` | Accurate. |
| Pain sorted first (15 Sep); advise then allow (28 Nov); weeks on plan (13 Nov); park and go quiet (14 Nov); pregnancy one switch (15 Nov); floors and stall ladder, food by the week (11 Dec); More detail (6 Dec); never mention price (28 Nov); emergency wording "Use as written" (4 Dec) | All yes | The 4 Dec approval covers the wording for when the coach cannot be reached. Using the same words in every chat still needs the owner's word, as the assessor says. |
| Row 24, "no red or amber" | Nearly | The 11 Dec ruling keeps three bands for a day's calories, drawn as marks (dot, ring, warning triangle) and not colours. A day far off target does carry a warning triangle. Not moral language; the verdict stands. |
| "Never say it is an AI" | Correctly described as a coach instruction, not a dated ruling | Nothing to add. |

## 5. Corrected scores

| Area | Assessor | Mine | Why I differ |
|---|---|---|---|
| 1. Screening at setup | 5 | **5.5** | The gentle walking start is the default for the inactive beginner on fat loss or conditioning, which the assessor missed. UK guidance does not ask for GP clearance for stable conditions. Against that I confirmed jumps for a BMI of 36 with high blood pressure and sets of 3 at effort 9 for a 16-year-old. No symptom questions remains the main gap. |
| 2. Scope and referral | 6.5 | **6** | The emergency gap is wider than described: the coach is never told the 999 wording, the detector misses common phrasings, spinal red flags go to "a physio", a reaction needs a pen on record, and the after-care is chat-only. |
| 3. The AI coach and its assurance | 5.5 | **5.5** | Confirmed in full. The deploy pipeline not checking the exam is one more reason not to go higher. |
| 4. Behaviour change | 7 | **6.5** | The design is as good as described, but "weeks on plan" demands 3 of 3 on a three-day plan and would show a steady 2-of-3 trainer zero good weeks in twelve. |
| 5. Monitoring loops | 6 | **5.5** | The fat-loss review falls silent for the lean and for under-eaters, including the "too fast" add-back. The loop is strongest where risk is lowest. |
| 6. Claims and regulation | 4.5 | **5** | The gap is real, but two of the regulatory sources quoted do not say what the row needs. No protected titles, no result promises and honest allergen wording deserve the half point. |
| 7. Data and privacy | 4.5 | **4.5** | Confirmed in full. |
| 8. Education | 7 | **7** | Confirmed (11 lessons, not 13). |
| **Whole domain** | **5.5** | **5.5** | The plain average is 5.75 on both sets of scores. Safety and honesty areas should weigh more, so 5.5 stands. |

## 6. Faults the assessor missed

1. **The coach's instructions never contain 999 or NHS 111.** For chest pain they say only "your first words are what to do". (`index.ts:2874`)
2. **The urgent-symptom detector is narrow.** Of my 14 genuine emergency phrasings, 3 got the 999 line, 4 got the physio line and 7 were not recognised at all. (`urgent.out`)
3. **Spinal emergency signs get "a physio's call".** (`urgent.out`; NHS back pain page)
4. **The allergic-reaction line needs a pen on record, and setup never asks about a pen.** (`behave.out`)
5. **After-care for a red flag depends on the AI's wording and exists only in chat.** (`ChatAssistant.tsx:9744`)
6. **The "losing too fast" protection is off for BMI 18.5 to 20 and for anyone logging under the floor.** (`stall.out`)
7. **"Weeks on plan" needs every session on a 2-day or 3-day plan.** (`behave.out`)
8. **The app breaks its own jump rule in warm-ups** for a health condition and for a BMI of 35 or more. A heart-condition tick also leaves sets of 4 reps in place. (`plans.out` A, B)
9. **Medicine replies with doses and numbers pass the filter.** (`behave.out`)
10. **The automatic deploy does not check that the coach exam is current.** (`deploy-backend.yml:76-79`)
11. **The owner's playbook asks for a kind one-line note after a bad food day; no code does it.** (`docs/PLAYBOOK.md:35`; search of `src/lib`, `supabase/functions`)

## 7. Strengths the assessor missed or understated

1. **A walking start by default** for the inactive beginner with a fat-loss or conditioning goal. (`cardio.out`)
2. **Missing height or sex gives no calorie target at all**, and an unreadable health list is treated as cautious. Both fail safe. (`targets.out` 3, 4; `health-conditions.ts:42-52`)
3. **Setup has its own guard** that answers a condition-safety question with the GP line at once. (`behave.out`)
4. **Pregnancy rules are stricter than the NHS page** and held on three hard cases. (`plans.out`)
5. **The app's own rulebook already ranks the two top fixes** (rank 3: fixed red-flag wording and routing; rank 13: eating-disorder stop rules naming the GP and Beat). (`docs/research/coaching-rulebook-2026-12-10.md:3053, 3063`; rules I1 and N17 at lines 1409 and 1815)
6. **A practical emergency lever exists**: with the AI key removed, the app's own safety lines take over.

## 8. Recommended changes: what I would add, drop or reorder

| Assessor's change | My view | Detail |
|---|---|---|
| 1. Guaranteed 999 line in every chat, wider trigger list | **Keep first, and widen** | Also: put the wording into the coach's instructions; widen the detector to everyday phrasings (nearly passed out, heart skipping, out of breath, arm or jaw pain, coughing blood); send spinal and stroke signs to 999 and not to "a physio"; give a described allergic reaction the 999 line whether or not a pen is recorded; trigger the session stop and the 48 quiet hours from the person's words, not the AI's reply, and on screens too. The rulebook already lists these trigger words (rule I1), so little is new for the owner to decide beyond saying yes. |
| 2. Say it is an AI | **Keep second** | Justify it by honesty, consumer law and Google's own practice. Drop the claim that advertising guidance requires it. |
| 3. Fixed response to eating-disorder signs | **Keep, and add** | Add: stop the silence. Someone losing more than 1% a week at BMI under 20, or logging well under the floor, should get the fixed message and the calories added back, not nothing. |
| 4. Symptom questions; "yes" starts gently; remove jumps | **Split in two and soften one half** | (a) Do now, no owner decision needed, a coaching fix: apply the existing jump rule to warm-up items, and keep sets at 6 reps or more for a heart or blood-pressure tick. (b) Owner: add the three symptom questions. A "yes" should bring the GP line and the gentle start. Do not hold everyone with a ticked, stable condition on walking until a GP agrees; UK guidance says clearance is not routinely needed and over-caution puts people off. |
| 5. Run the exam, pass mark, human review | **Keep, and add** | Add the exam-freshness check to the automatic deploy for the coach, so a stale exam blocks it. |
| 6. Consent, notice, risk assessment | **Keep** | No change. |
| 7. 18+ or safe 16 to 17 | **Keep** | The strongest source is the NHS sentence, confirmed word for word. |
| 8. Diabetes line; ask about injections and kidney disease | **Keep the line; drop the hold** | Drop "hold maintenance calories until they confirm". It is not supported by the UK guidance I opened and it gates people. The fixed "speak to your diabetes team, especially on insulin" line is right. For weight-loss injections there is a positive message available from the Chief Medical Officers: strength training matters more, not less. |
| 9. Join the checks; finish the cycle | **Keep** | No change. |
| 10. Goal and reason; message default; lessons | **Keep, and add** | Add: count 2 of 3 as a week on plan (or show sessions done out of planned), so steady imperfect training is not shown as failure. |
| New | **Add** | Take the "first week back has fewer sets" sentence out of the coach's reasons, or build it (assessor's row 15; small). Build the playbook's kind one-liner for a bad food day. |

Order I would use: 1, 2, 4a (quick coaching fixes), 3, 6, 5, 4b, 7, 8, 9, 10. Changes 1, 2, 6 and the exam run still belong before real testers are invited.

## 9. What I could not check

- **What the AI coach actually writes today.** Every coach test here used replies I invented and ran through the app's real filters. The live service needs keys this session does not have.
- **Which version of the coach is deployed, whether phone notifications are live, and anything on the live database.**
- **Pages I could not open**: asa.org.uk, support.google.com, ico.org.uk, bjsm.bmj.com, the PAR-Q+ form, Beat's site and nice.org.uk. For these I had search excerpts only, marked above. Advertising rule 13.3 and the NICE guideline wording were not confirmed at all. The session's network would need those hosts allowed.
- **One PMC paper** (Whitfield 2017) showed a robot check; I have a search excerpt, not the text.
- **Real users.** There are none yet, so nothing about behaviour change or message load can be measured.
- I did not run the two long plan checks or any browser check, as instructed.

## Appendix: my scripts and outputs

All in `/tmp/claude-0/s/569630305575/scratchpad/research-scratch/verify-coaching/`.

| File | What it does |
|---|---|
| `urgent.ts`, `urgent.out` | 15 symptom messages through the server's medical filter, the offline answer and the 48-hour-quiet test |
| `plans.ts`, `plans.out` | 36 sixteen-week plans for 9 awkward people (conditions, pregnancy, a 16-year-old, a 72-year-old), scanned for jumps, lying moves, low reps and effort |
| `cardio.ts`, `cardio.out` | Cardio, warm-up and walking-start prescriptions for five people |
| `targets.ts`, `targets.out` | Calorie and protein targets for 10 awkward bodies |
| `behave.ts`, `behave.out` | Weeks on plan, 4 allergic reactions, 7 setup health messages, 4 medicine replies |
| `stall.ts`, `stall.out` | The fat-loss review for 4 people, including a lean woman and an under-eater losing fast |
| `ready.ts`, `ready.out` | The fatigue check on 6 sets of answers |
| `tables.txt`, `exported.txt` | Database tables against the data-export list |
| `web/` | Saved copies of the NHS and gov.uk pages I opened |

Commands also run in the app copy: `npm run test:coach-exam-fresh` (6 checks failed, as the assessor found) and `npm run test:user-data` (all passed). Nothing in the app copy or the assessment file was edited.
