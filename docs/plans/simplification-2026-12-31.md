# Simplification plan (31 Dec 2026)

For the lead, from three read-only audits of the live version (559b40fa). Nothing in the live tree was changed.

**The answer to his question: yes.** Rules fight in two places that matter: when he edits a plan, and in what the coach is told. Some plan rules do nothing. Most of the rest do real work, so this is eight small steps, not a clear-out: removing the lot at once made plans worse (engine audit: 493 more oversized days on 314 people).

## The five boldest claims, checked again
New invented people the engine audit had not used (seeds of my own): 200 for claim 1, 174 for claims 2-4 (80 drawn, the 54 named hard cases, 40 more).

| Claim | Result |
|---|---|
| 1. An edit lets an older balance rule override the weekly-volume owner | **Holds, and is bigger.** An edit that changed nothing moved sets for 56 of 200, on another day for 39, past the set limit for 4 (all beginner or novice, two with a sore back), past the time for 2. The real swap and removal roads call the same function. |
| 2. Nine passes do nothing | **Holds here.** All nine off together: 0 of 174 plans changed in any field. The lighter-week set cap is one of the nine and is a safety rule nobody has yet made bind, so it stays until step 8. |
| 3. Dropping the first of three time cuts is "the best plan improvement" | **Not safe as stated.** Under-trained muscle-weeks fell 382 to 308, but 6 people got worse (14 better), the app's own score fell for 7 and rose for 2, and there were 402 more exercise rows and 313 more two-set ones. He marked a plan down for too many exercises. Taken out of the early steps. |
| 4. Five copies of the thigh rule are one rule | **Holds.** The three middle copies off: 1 of 174 changed, by one set, and that week then broke the 2.5x limit. **And the rule misses what he complained about**: no week breaks it, yet 347 of 2,088 weeks (32 people) have 4 or fewer hinge and hamstring sets beside 9 or more for quads (my count, single-leg work counted with quads). |
| 5. The coach is told things that are wrong or clash | **Holds.** Read in the live text and still there on the chat-freedom branch: "no health questionnaire" (Profile has a Health check row), a pull-up bar and bag for bodyweight-only, class-day sessions "made the lighter ones", session length "on the Profile screen", "take a set off each lift for two weeks" beside "never name a number of sets", and three routes for "I slept badly". |

Also checked: the weather check blocks "I don't have live weather updates" (4 of 5 fires wrong). The "already done today" check fired on true praise for logged bests and on **"For today, stop the squats" said to a pregnant woman with pelvic pain**. The second is a safety reason to narrow it.

**Not checked by me:** the coach and rulebook size estimates, the 9,216 grid, the persona audit, any gate, any live model call.

## Before starting
Two branches overlap this. Engine steps start after **plans-paired-fixes** merges (it rewrites about 300 lines of the plan file, so re-run the switch-offs there first). Coach steps start after **chat-freedom** merges (it already fixes the busy-day rule and part of the canned replies). One step per branch, never two at once.

## His direction for the coach (31 Dec 2026), ahead of steps 1, 5 and 6

His words: "we have an AI chat, but it still responds with canned, ready responses rather than hearing what the user is saying and responding on that, but keeping to the rules that we've set."

So the rules are LIMITS the coach works inside, never scripts it recites:
- The coach writes every reply, in answer to what he said. The app supplies facts (his plan, week, food, health) and limits (what is not allowed, and why).
- App-written words stay only for safety (red flags, pain, GP hold, pregnancy, allergens) and for what a change will do on its card.
- A reply that breaks a limit goes back to the coach to say again, with the reason. It is never swapped for a set sentence outside safety.
- **First piece of work after chat-freedom is live: a trial, not a trim.** Write a short coach from scratch (about 30,000 characters: who he is, the limits, the tools) and run it beside the live one on the same messages (the 62, his nine, the safety phrases, 30 new follow-up conversations), marked blind, with brief thinking on and off. If it wins and breaks no safety case, build it; steps 1, 5 and 6 then become part of it. If not, trim line by line as below.

## The eight steps

### 1. Correct what the coach is told (under a day, low risk)
- **Removed:** the wrong or clashing lines: pull-up bar and bag; class days "lighter"; session length and training days "on Profile"; the two-week set offer (two places); the "cottage cheese, it's off your plans" example; the old stuck-lift advice (deload, variation swap, 10% off); the dead [ACTION] tags; the fixed allergy counts.
- **Replaces it:** one route for how he feels today (the readiness tool, his 15 Dec ruling); time goes to shorten; volume change is for lasting changes. The sore-knee example becomes the three-way pain question.
- **Needs him:** the health-check wording, in both prompt copies, VISION and the check that holds the old line. **APPROVED 31 Dec 2026 ("Yes, use that wording"):** "When you set up, I asked a few health questions. They tell me if you should see your GP before training. They're not a medical check-up, so if anything has changed or worries you, speak to your GP." Being built on the chat-freedom branch. It is medical wording. The lead signs the allergy facts.
- **Proof:** the 62 everyday messages and his nine, five runs, before and after; new cases for tired, short on time, always too much; a coach exam run, no hard-rule breach added.

### 2. One balance rule when a plan is edited (value high, risk medium)
- **Removed:** the edit road's own chest:back 1.25 rule and its freedom to move sets on a week that was already fine.
- **Replaces it:** an edit is judged on what IT changed, by the weekly-volume owner's own count and band (1.5), and no set is added past the day's set limit or the chosen time. The card's sentence reads the same figure.
- **Do not** only change 1.25 to 1.5: the audit measured 23 of 120 still changed.
- **Proof:** a no-op edit changes nothing on 640 people; no day newly past its cap or time after a swap, removal, ban, volume change or rebuild; test:edit-keeps-the-bar, edit-road-stops, session-edit, coach-volume-schedule; nobody-worse unchanged (it covers new plans, so also compare his six after one swap and one removal).

### 3. Delete eight plan passes that do nothing (low risk)
- **Removed:** the base week's set hierarchy, load coherence and per-set matching; the second main-lift rest floor; the second rest trim; the filler-yield step; the drop-a-spare-press loop; the second mobility top-up.
- **Replaces it:** nothing new; the weekly versions already do the first three. Turn the rest floor and "no day over time" into gate checks on finished plans.
- **Proof:** identical plans on the full 9,216 grid, the nobody-worse people and his six. Identical plans need no blind mark. One changed plan means that pass goes back. test:rest-floors, filler-yields, session-length, push-pull-score, and measure:personas unchanged.

### 4. Cut CLAUDE.md from 415,000 characters to about 30,000 (documents only)
- **Removed from that file:** reversed rulings, measurements, war stories, stale file sizes.
- **Replaces it:** current rules one line each with date and link, plus a "ruled, not built" list; full rulings with his words in docs/rulings by area, one safety page, a history file and a testing-lessons file. Correct as it moves: heavy on class days IS built; the 22 Dec reminder limits replace the three older sets; the parity list's two stale lines.
- **Proof:** a script shows every quoted ruling exists somewhere in docs; a second reader checks the safety page clause by clause; the gates that read these files pass. **Moved, never dropped.**

### 5. Stop the reply checks blocking good answers (medium)
- **Changed:** "already done today" fires only when it tells him to do a lift he has done; never on praise, food, or a "stop" or pain reply. Weather lets through "I don't have it" and any number he gave. Safety promises reads food sentences only.
- **Merged:** the three "safe or free of" word lists into one, keeping every phrase any of them catches. The retry is told every problem at once, and one bad sentence is removed rather than the reply replaced.
- **Proof:** replay the 811 saved replies: every true catch still caught, the false ones pass; the "all totally safe" sushi reply must still go; the 62 messages same or better, fewer canned lines.

### 6. Say each coach rule once, and merge split tools (large value, medium risk, slow)
- **Removed:** rulebook lines that repeat a tool's own description (22,000 characters nearly word for word, about 41,000 closely), then split tools, one family at a time: food in a meal, taking a log off, logging sets, today's session, settings. Estimated 79 tools to about 38.
- **Replaces it:** the tool says when to use it; the rulebook keeps a short routing table. The server turns a merged call back into today's card names, so cards, Undo and the pain and GP holds see no difference.
- **Proof, each family:** the 62 messages and a full exam, same questions, run twice before to learn the normal spread. Right-tool rate, voice and hard rules same or better, or the family is put back.

### 7. One thigh rule that does what he asked for, and one mobility top-up (plan change, medium)
- **Removed:** the three middle thigh copies; mobility sized before the owner and again after.
- **Replaces it:** the exercise swap in the base week plus ONE step in the owner, with a real minimum of hinge and hamstring sets, which the 2.5x ratio does not give; mobility sized once, last.
- **Check first:** paired-fixes has a related hinge rule. Extend it, do not add a second.
- **Proof:** weeks with 4 or fewer hamstring sets beside 9+ quad sets fall from 347 of 2,088 on my sample; nobody-worse; his six rebuilt; the blind mark same or better; sore-back, sore-knee and no-kit people read one by one.

### 8. One final order for new plans, rebuilds and edits (last, high risk, only if 1-7 went well)
- **Removed:** the separate end-of-road versions of set cap, easing, balance and tidy; the lighter-week cap copies; the even-week and light-day passes; then a fresh trial of the first time cut.
- **Replaces it:** one function: his lifts, hard stops, set cap, time, the owner (first taught to even the week and to stop pulling passing 1.5x), lighter week, mobility, pregnancy hold last.
- **Proof:** build a case where the lighter-week cap binds BEFORE touching it; a no-op rebuild returns the same plan; the owner run twice changes nothing; every pregnancy, injury, ban and edit-road gate; nobody-worse; blind mark and his six same or better. Drop the time-cut change if exercise counts rise.

## Never touched by this work
Injury and ban filters, knee and other rehab, allergens and food labels, pregnancy rules and the late-pregnancy hold, health conditions and the GP hold, red-flag wording and pain triage, load ceilings, beginner and sore-back set limits, medical scope, pregnancy-eating and unlogged-lift checks. A quiet sample is never a reason to remove one. They may be moved only with a case where they bind, shown working before and after. His quoted rulings are moved, never deleted, and no saved plan or log is rewritten.

## The bar for every step
1. Meant to change nothing: identical output on the full grid.
2. Meant to change plans: nobody-worse passes with no new exceptions, his six (Priya, Tom, Karen, Dev, Marek, Alan; mean 5.7) and the blind mark (5.5) same or better, on the same people and seeds.
3. Coach: the 62 everyday messages and his nine, same or better, plus the exam.
4. Otherwise it comes out. No patch on top to rescue it.

## Stopping the pile growing again
1. **Fix the owner, not the symptom.** Each area has one owner: weekly volume, food grading, coach messages, each coach tool. A new fault is fixed there. A new pass, check or prompt rule must say in the change what it replaces.
2. **Ceilings that only go down, checked on every run:** number of plan passes, coach fixed text, number of tools, CLAUDE.md at 30,000. Adding means removing first.
3. **A reversed ruling deletes the old one** in the same change: code, prompt, check and document.
4. **A bad reply becomes a test message first,** then a corrected line. A new rule is the last resort.
5. **A switch-off run once a month:** each pass off, one at a time. Whatever changes nobody is deleted, or gets a case where it binds.
