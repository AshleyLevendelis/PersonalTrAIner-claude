# Coach messages that coach (plan, 22 Dec 2026)

Ashley's brief of 22 Dec 2026, "Coach messages that actually coach": the messages feel preset and repeat, the next one
comes even if he did not answer the last, and they ask about a workout that has not happened. "I want it to give real
coaching and real value." The brief is his confirmed ruling.

**BUILT, all nine steps, 23 Dec 2026 on `claude/coach-messages`; not merged, not deployed.** What was found, decided and
measured is the BACKLOG entry "COACH MESSAGES THAT COACH". Question 1 is built as his rule is written (A), 2 and 3 as
recommended (A); each is his to change. The text below is the plan as it was written before the build, except where marked.

Traced on `main` at c03cc726. **Build on `main` after the weights branch lands**: that branch changes the progression
readers and `chat-gemini`. Names marked (W) exist only there.

**One line: one decision, made from a fact, at the right time, at most one waiting, or silence.**

---

## 1. How it works today

### Who can speak, and what stops it

| Message | Decided by | Surface | Words |
|---|---|---|---|
| Red-flag check-in | `coach-nudge.ts:479` | chat | fixed |
| Birthday, "how did it feel", missed yesterday, raised heart rate or short sleep, easy session ran hard, personal best, weeks on plan, "feeling good for it?" (in this order) | `pickNudge`, `coach-nudge.ts:190-304` | chat | **always fixed** |
| Clash (hard class by heavy legs) as the day's hello | `coach-nudge.ts:504-508` | chat | **always fixed** |
| Daily hello: welcome back, feel, missed, moved, recovery, then a rotation of check-in / noticed / session | `pickOpener`, `coach-opener.ts:201-420`; said at `ChatAssistant.tsx:2024` | chat | written, else fixed |
| Greeting of an empty chat | same function, `ChatAssistant.tsx:2114-2193` | chat, never saved | written, else fixed |
| Clash, pattern, Saturday review, Sunday plan, meals, protein | `momentsToRaise`, `coach-moments.ts:412`, called at `ChatAssistant.tsx:2029` | chat | **always fixed** (`ChatAssistant.tsx:2039`) |
| The 14 phone moments (`MOMENT_KEYS`, `coach-moments.ts:36`) | the same rules, **a second hand-kept copy** in `_shared/coach-moments.ts`, run hourly on the hour by `runReachOut` (`_shared/reach-out.ts:345`) | phone and chat row | written, else fixed |
| "I've turned my messages down" | `turnDownFor`, `engagement.ts`; `ChatAssistant.tsx:1844` | chat | fixed |

Not unprompted, and untouched here: the ease-off question after a logged run (`ChatAssistant.tsx:11321`) follows his own
tap; replies; `accountability.ts` (a line for the coach's replies).

- **Caps.** 1 / 3 / 5 a day by Light / Normal / Lots (`coach-moments.ts:245`), chat and phone together. Gap 3 hours, but
  only 30 minutes for a chat event (`coach-nudge.ts:325`). Same moment never twice a day or two days running, except the
  morning reminder and the clash (`reach-out.ts:336`). 8am to 9pm on the phone.
- **Quiet.** Red flag 48 h (`quiet_until`), plan paused, more than 14 days since any log.
- **Answered** means `coach_moment_log.answered_at`: his next chat message within 12 hours, or a tap on the small
  shortcut (`moment-log.ts:29,59`). Training is not an answer. A tap on the notification is not recorded. **Nothing
  reads it to hold a message back**: its one reader is `turnDownFor`, after the same moment is ignored three times.
- **The chat waits only for "unread"** (`ChatAssistant.tsx:1991`), so once he has looked, the next may follow in 30
  minutes, answered or not. The phone does not even wait for unread.
- **Fixed sentence.** `coachMessage` (`coach-voice.ts:570`, second copy on the server). Used on any refusal in
  `checkCoachLine` (`reminder-writer.ts:154`), a slow or failed call (8 s phone, 4.5 s chat) or no key. Only a
  `console.log` records it, and a timeout, an HTTP error, a cut-off reply and an empty reply all read as "empty"
  (`gemini.ts coachShortLine` returns null for all four).
- **Facts from the phone.** `days_ahead` (yesterday, today, tomorrow, one pattern, the week's bests) is sent only while
  **Home is on screen** (`Dashboard.tsx:301`). A session moved or swapped on Exercise or in the chat leaves the server
  naming the old one until Home is next drawn.

### Where the brief and the code differ

1. **"`session-review.ts` already works out what was planned and done"**: true, but it returns prose for the coach's
   prompt, not facts. The after-session facts come from the engine readers in section 4.
2. **"Setup writes morning and never asks"**: right. But one other writer exists: the coach's sport card can set
   `preferred_time` from a gym time he stated (`ChatAssistant.tsx:7123, 10825`). An "evening" may be real; a "morning"
   never is. Neither is read any more; that card writes the new answer instead. The chat is where the false morning
   bites: past 1pm it reads today's session as over (`ChatAssistant.tsx:679`).
3. **"Fresh wording exists"**: on the phone and in the hello only. Every chat event and moment is fixed by design, so the
   words he sees in the chat are canned even when the writer works.
4. **"Raise your weights" (`beat_target`) is dead**: nothing in the app makes that offer any more. Delete it.
5. **"Every message inside 8am to 9pm"**: kept for the phone. A message in the open app may come at any hour, because he
   is there (an early trainer's after-session note).

---

## 2. The design

### Files

| New | What | Replaces |
|---|---|---|
| `src/lib/coach-decide.ts` | THE decision. Pure, no imports, no clock. Copied to `_shared/` by `sync:shared` | both `coach-moments.ts`, `pickNudge` / `pickUnprompted` / their stores in `coach-nudge.ts`, `dayAllows` / `mayNotify` / `factsFor` in `reach-out.ts`, `turnDownFor` |
| `src/lib/coach-says.ts` | One fallback sentence per finding, built from its fact, or null. Pure, no imports, synced | `coachMessage*` in `coach-voice.ts` and the server's copy |
| `src/lib/coach-findings.ts` | App only. Turns the engine's readers into findings | `patternAheadOf`, `weekBestsOf`, `noticedFact`, the feel / missed / best events |
| `src/lib/coach-packet.ts` | App only. Builds the packet and sends it | `moment-facts.ts` for `days_ahead`; the Dashboard call |

`reminder-writer.ts` stays (server only) with a new brief and more checks. `coach-opener.ts` shrinks to the greeting of
an empty chat and `sessionMovements`. The files the synced pair may not import each other: `decide` takes the sentence
function as an argument. **A finding whose sentence is null is not a candidate**, so a message with no fact cannot exist.

`decide(state, say)` returns `{ kind, finding, point, state, forDate, text, chips, shortcut }` or `{ silent: reason }`.
The server calls it hourly. The app calls it on open, on return, every ten minutes and when a session ends.

### Kinds and their limits

| Kind | Limit |
|---|---|
| `before` | one per session date |
| `after` | one per session date |
| `other` | one a day, **three in any 7 days**, 3 hours after any other message, never on a day whose `before` (today's, or tomorrow's for an early trainer) is still to come: it would block it |
| `comeback`, `door_open` | once each per lapse; sent even over an unanswered message; not counted in the three |
| `ask_time` | once ever; chat only |
| `birthday` | once a year; chat only; not counted in the three |
| `red_flag_checkin` | unchanged; outside every rule here |
| `welcome_back` | chat only, when he opens the app after 10 or more days (his 8 Oct ruling); once a lapse; outside the block, because he has come to the app |

Three is the ceiling of his "two or three". Silence is the normal result.

### The usual time (`usualTime`, in `coach-decide.ts`)

Computed on the phone from the last 56 days and sent in the packet as local minutes.

- **One sample per session date: its first set.** Join `exercise_set_logs.session_id` to `workout_sessions.date`.
- **Trust a stamp only if** the session has 3 or more working sets, first to last set spans 10 minutes or more, no set
  is stamped exactly 12:00:00 (UTC or local), and the stamp's local date is the session's date. This drops: a past day typed in (all
  four routes stamp noon: `WhatHappenedSheet.tsx:371`, `OwnWorkoutSheet.tsx:166`, the chat's past-day save, the 2 Aug
  import), a session told to the chat afterwards (every set has one stamp) and a session logged in one go at bedtime.
- **Never use** `workout_sessions.started_at` (a chat log writes "now") or `finished_at` (a stale session is closed later).
- **Cardio** counts only when it is that day's planned session: `started_at`, else `completed_at` minus its minutes. A
  walk to work must not move his gym time. **His own workouts** count: same table, same stamps.
- **Median, newest 8 samples:** that weekday with 3 or more; else its group (Monday to Friday, or the weekend) with 3 or
  more; else unknown. Weekdays never answer for a weekend.
- **It varies:** when more than half the samples sit over 90 minutes from the median, treat as unknown.
- **Clock changes** are handled by converting each stamp with `Intl` in the phone's zone. **A new time zone:** the packet
  keeps `zone`; when it changes, the old usual minutes stand and only sessions since the change are learnt from, once
  there are 3 (7am at home is 7am abroad, not 2am).

### Asking once

When nothing is learnt, no answer is stored and the first-run introduction is behind him, the first message is:
"When do you usually train? I'll time my messages around it." with **Morning / Lunchtime / Evening / It varies**.

- The app takes the tap itself (no coach turn) and stores `notification_switches.training_time = { answer, at }`, with
  `training_time_asked_at` when asked. That column is live JSON, **so no migration**. Read fresh, merge, write.
- Morning reads as 07:00, lunchtime 12:30, evening 18:00, "it varies" as unknown. Three real sessions replace it.
- The sport card's gym time writes the same answer. `preferred_time` keeps its value (the column cannot be null) and
  **nothing reads it**: `sessionCutoffHour` and its callers go, and the coach's own context
  (`ChatAssistant.tsx:2721`) is sent the learnt or answered time, or "not known", in place of the false "morning".

### When each kind may go (his clock)

| Kind | When |
|---|---|
| `before`, usual time 9am or later | from 2 hours to 30 minutes ahead, not before 8am. The hourly run lands 1 to 2 hours ahead |
| `before`, usual time earlier than 9am, or unknown | the evening before, 7pm to 9pm. It assumes nothing: tomorrow's session cannot have happened |
| `after` | within 3 hours of Finish, or of the last planned working set (`workIsDone` (W), `session-next.ts`). In the open app any hour; on the phone 8am to 9pm. Later than that it is dropped, never sent next morning |
| not logged | only with a **learnt** time (never an answer or a guess), 4 hours after it, before 9pm. So never for an evening trainer |
| yesterday not logged | next day, 10am to 8pm. The day is over, so no usual time is needed; it says "isn't logged", never "you missed" |
| other findings | noon to 8pm; low protein 5pm to 8pm; the week, Saturday from noon |

**"Soon after he finishes" is the app's job, not the clock's.** Finishing happens in the app (the watch's End is applied
by the phone app), so the app decides there and then, saves the message in the chat and lights the button. It also sends
the finding ahead, so if the app was shut at the last set or the save failed, the next hourly run sends it to the phone
if still inside 3 hours. No database trigger: the server cannot work out the facts, and it would be a second way to send.

### One unanswered stops everything

`isBlocked` reads the newest `before` / `after` / `other` / `comeback` / `door_open` / `ask_time` / `birthday` message on
either surface. It is answered when, **after it was sent**, any of these is true; no 12-hour window:
- he sent any chat message (`chat_messages`, role user) or `answered_at` is set;
- he tapped its button or its notification (new: `public/sw.js notificationclick` and `native-push.ts` pass the message
  id; the app marks it tapped);
- he trained: a set, cardio or finished session stamped later.

Seeing it is not answering. Every message that asks nothing carries one small button, **"Got it"**, taken by the app with
no coach turn, so clearing it costs one tap. `waitingOnAnswer` (an open offer) still holds the app back.

An answer never releases a second message at once: the limits above still hold.

**Question 1 is settled (the lead, 23 Dec 2026): his rule as written.** An unanswered note holds back the next heads-up.

### The lapse

- **The brief's 3 quiet days, read literally, fires on Monday at 8am for somebody who trains Monday to Friday and last
  trained on Friday**, before Monday's session. **Recommended and planned: count from the first planned session that went
  by with nothing logged, that day included.** Trained Friday, nothing Monday: comeback Thursday. 14 days counts from the
  same day. Rest, moved and swapped days are not sessions; a paused or finished plan has none.
- Say it on day 3 to 6 and day 14 to 20 (not only the exact day: today a failed run loses it), once since his last log.
- After "the door is open": nothing until he trains or writes.
- Read marks for 21 days back (3 today, `coach-reach-out/index.ts:128`).

### What the server knows, and how stale it may be

Nothing is logged without the phone app, so a packet stays true until he uses the app again; only the calendar moves.
The packet goes in the live column `coach_moment_facts.days_ahead`, under a new key `coach`:

```
coach: { v: 2, at: ISO, zone, usual: { Monday: {min, basis: 'learnt'|'answer'} | null, … },
         days: { 'YYYY-MM-DD': DayFact } (yesterday to 7 days ahead),
         after: Finding | null, findings: Finding[] (ranked), foodQuiet: bool }
```
- The old keys (`days`, `pattern`, `week`) are still written until the new function is live, so neither side breaks.
- **Sent by the coach screen, which is always mounted, not by Home**, on every change of plan, moves, logs, finish or
  quiet, deduped as now.
- **Read live by the server, every run:** sets and cardio since, session marks, moves, pause, quiet, answers, sent rows.
  A move's target day uses the origin day's fact; a day marked rest, moved away or swapped has no session.
- **If anything was logged after `coach.at`, every finding about a lift is dropped** (another phone knows more). Also
  dropped: "too hard" and low protein over 3 days old; everything over 14 days old. Usual times stand for 56 days.
- No `coach` key (an old app): the server says only comeback, door open and "isn't logged yesterday".

### The memory of points

`point` = subject and finding (`bench-press/short`); `state` = what would make it news. **Not said again within 14 days
while both match, on either surface, in any kind** (the Saturday week skips it too). A changed state is news:

| Finding | state |
|---|---|
| short set, all at the top | the weight |
| stall | the weight and the option offered |
| best | the record |
| before | the weight, last time's reps and the aim |
| recovery | the first day of that run |
| too hard, low protein | the Monday of that week (so weekly at most) |

"Three sessions" becoming "four sessions" is not a change. Acceptance 8 is this rule.

**Ledger.** `coach_moment_log`, one row per message on either surface. New nullable column `detail jsonb`:
`{ point, state, for_date, by: 'coach'|'fixed', why }`. The same object always rides on `chat_messages.action_data.detail`
(live JSON), and readers take the union by `chat_message_id`. **Before the migration it therefore works**; the one loss is
that Clear chat forgets points. Writes drop `detail` and retry on a missing column (`missing-column.ts`); reads `select('*')`.

**No two at once.** Both surfaces first reserve in `coach_notifications_sent` (unique on person, day, moment; its owner
insert policy already exists; session kinds reserve as `before:<session date>`, so tomorrow's never clashes with today's), then read the ledger once more and give the reservation back if a newer message is there.

### Written, or the fact in plain words

`writeReminder` for both surfaces. The app asks `chat-gemini` with a new `mode: 'moment'` (the old `opener` mode stays for
one release for phones with the old app); any failure uses the fallback at once. The brief gives the finding's three
parts: what was noticed, what it means, the one thing to do, each already worded from the app's rules.

Checks kept: length, sentences, formatting, foods, numbers, false claims about the day, names not on the plan, invented
causes, promises, empty praise, held-back fixes. Added:
- it names the lift or session and holds at least one of the fact's numbers, where the fact has them;
- the one action is there (the finding's own key word: "rest", "stay at", "add", "go to");
- **no form or technique** (form, technique, posture, brace, elbows, depth, tempo, range of motion);
- **no diagnosis** in a recovery message (ill, sick, infection, overtrained, hormones, stress, anxiety, insomnia);
- **no guilt** (missed, skipped, should have, only, behind, fell off, let down, excuse) in any message;
- one question at most, and only if its buttons answer it.
The greeting is no longer compulsory: "Hey" first every time is part of what reads as preset.

**The count.** `why` gets real reasons: split `coachShortLine`'s null into `no_key`, `timeout`, `http_<code>`, `cut_off`
(finish reason) and `empty`, then the check's own reason. One question answers "how often, and why":
```sql
select detail->>'by' as by, detail->>'why' as why, surface, count(*) from coach_moment_log
where sent_at > now() - interval '30 days' and detail is not null group by 1,2,3 order by 4 desc;
```
Each run's log line also tallies why people were left in silence.

### Sleep and heart rate

Read on the phone when the app is open, never stored, never in the packet (his 26 Nov ruling; the packet's builder has no
sleep or heart input at all, and a check holds that). They can shape a message only in the open app, before the session,
and that message takes the day's `before` place at any hour. If the app stays shut, they are not mentioned.

### Situations

| Situation | What happens |
|---|---|
| Moved | the target day gets the origin's fact at that weekday's usual time; the old day gets nothing |
| Swapped for an activity, chosen rest, declared missed | no before, after or "not logged" for it |
| An exercise swapped or removed | packet re-sent; the new main lift, or silence if it has no history |
| Session deleted | its `after` is withdrawn from the packet; the day is untrained again; points already made stand |
| His own workout | counts as training and as an answer. An `after` only for a new best: there is no prescription to judge it by |
| Two sessions in a day | one before, one after, about the plan's session |
| Finished short, or ended by a red flag | no finding about the sets not done; red flag: quiet 48 h as now |
| Deload, testing week, first session back after a break | no short set, stall or "all at the top"; a best may be said |
| Paused, plan ended | nothing |
| Pregnant, or a health condition | the card's own number and words only (weights already hold from 28 weeks). No "all at the top" step unless the card takes it. Heart-rate zones stay barred |
| Eating very little, or a health turn in the chat (`fat-loss-quiet.ts`, 48 h) | `foodQuiet`: no protein message. Never one about weight, calories or a deficit |
| Failed read | silence, never "he didn't train" |

---

### Changed after reading the first four-week simulation (the lead's decisions, 23 Dec 2026; these win over the text above and below)

1. **A best is news or it is not said.** Only when he lifted past what the card asked on a main lift, or beat the record by
   two ordinary steps or more; one in any 7 days, whichever message names it. The plan's own step up is not one.
2. **Every set at the top outranks a best**, and one message says both. It is said once a fortnight about a lift, and
   about an accessory once a week at most and never into a lighter week.
3. **The same shape never twice running.** `coach-says.ts` gives each frequent message two or three whole sentences with
   the same facts; `coach-decide.ts shapeOrder` takes the one used longest ago. The shape is kept with the message.
4. **No comeback while today's session may still come** (usual time not past, or not known). It waits, up to day 9.
5. **Short nights or a raised resting heart rate after the evening heads-up has gone** are one of the others: open app only,
   before the session.
6. **A usual time is tight:** four sessions in five within an hour of the middle one, that weekday's own, else its group's.
7. **A deleted session is not asked about.** Deleting takes the row, so `notification_switches.deleted_sessions` keeps the
   date for a week (`withSessionDeleted`; the app calls it at step 7, on the delete and on its Undo).
8. **The lighter week is said once** before a session; after one, "Next week is lighter, so it's 42.5kg".
9. **A new block is said once.** The block's own message goes from the weekend before it, and names the close variation when
   the new block hands the lift's day to one. A heads-up about the lift it named stays quiet.
10. **After a last set two or more reps under the range: one more rep on that set**, in the message after it and the next
    heads-up, on the way back to the reps the card asks for; or the full rest, where the log showed a short one.
11. No other message on a day that has had two.

---

### Changed after the independent review (23 Dec 2026; these win over everything above)

The reviewer ran 29 invented people for weeks through the real code. What they found, and what holds now:

1. **The newest word on training time wins.** An answer on Profile or in the chat is overruled only by sessions after it.
   With no answer, two sessions in a row at a new hour make the time *unsettled* (nothing is called "not logged" on it) and
   three make it the new hour. The server lets an answer newer than the packet win too.
2. **A pause he chose is no lapse.** Its dates are kept in `notification_switches.paused_spans`, in the same write as the
   pause; no session, quiet day, missed session or week count exists inside them.
3. **A point's state is the thing itself, never the calendar.** "Too hard" had the week's Monday for its state, a resting
   heart rate the night its run began: each said itself again word for word. All of them are constant now, so a fortnight
   passes. "Too hard" needs three marks over two sessions or more, and names the lifts.
4. **He is judged on the card he was shown** (`rowsShown`), never on the printed plan; a card that could not be worked out
   judges nothing.
5. **When no set reached the range, the weight is the matter.** A lighter one (the app's own reading of his best set, where
   the next card still stands above it), or an easier version where even his best set was two thirds of the reps or less,
   each with a button; else one more rep on the first set. "Back to N" only where he has done N at that weight. Pregnant,
   or health not read: no word of a shortfall.
6. **One point, one message.** The note after a session and the next heads-up share a point (`<lift>/next`). The heads-up
   then leads with another lift of the day that is on the move, or stays quiet. The lighter week is one point for both.
7. **Who heard too little:** with no notifications the heads-up is in the app all day until the first set; somebody who
   trains late hears from 8pm; a finished plan is said once, with the next one a tap away; a runner hears when the running
   stretch grows, the first run with no walking, the harder run and the longest in a month. Every one of those is in the
   plan or the log already; pace is not, and is not said.
8. **Fewer pairs:** nothing else from four hours before the usual time until the session is logged, or while a session is
   under way; the week waits for that day's session; the ledger is read once more after the words are written, on both
   sides, so a Finish in those seconds gives one message.
9. **The log is read once a visit** (`coach-log.ts`), by `completed_at`. The first build asked `exercise_set_logs` for a
   `date` column that no migration ever made: the live database would have refused it and the app would never have spoken.
   Every fake had the column. The fakes now refuse what the migrations do not have.
10. **More to notice, not more filler:** each frequent message has three to seven shapes that differ in what they lead with.
    A range wider than six reps is never quoted ("at least 6").

---

## 3. The facts, in order

Safety is not a message: the red-flag quiet is silence plus its one check-in. One finding is picked: the first below that
is live, inside its time, not said, and has a sentence. Numbers are the app's own; thresholds marked * are new.

| # | Finding, kind | Read from | Pattern or threshold | Meaning and the one action | Fallback, draft for the words step |
|---|---|---|---|---|---|
| 1 | Short nights, before (app open) | `sleepPicture().flag` | 2+ nights running, an hour under usual and under 7 h | offer the shorter session | "Two short nights in a row. Keep the main lift today and drop the extras if you're flat." |
| 2 | Raised resting heart rate, before (app open) | `recoveryFlag` | 3 mornings, 5+ over usual | same offer, no cause named | "{line} Fancy the shorter session today?" |
| 3 | Hard class by heavy legs, before | `aheadFacts` rule (move to `coach-findings`) | his 20 Dec "by design" days stay out | trim the extras, keep the main lift | "{Class} yesterday, squats today. Keep the squats and trim the extras?" |
| 4 | Too hard piling up, before or other | `tirednessBuilding`, else `feelRun().needsBackoff` | 3 lifts in 7 days; or 2 of 3 rough | offer a lighter next session | "You've marked three lifts too hard this week. Want the next session lighter so you recover?" |
| 5 | Last set short, after | `readSessionOn` (W) with the range that date prescribed | * a compound's last prescribed set 2+ reps under the bottom of its range (the same 2 as his 23 Nov set nudge) | **rest only if the log shows it**: gap before that set at least 15 s under the lift's `rest_seconds`. Else the next card's own answer | "Your last bench set fell to 5, three short, on 90 seconds' rest. Take the full 2 minutes before it next time." / "… We stay at 80kg next time and win those reps back." |
| 6 | Easy session ran hard, after | `easyRanHard` | its own | slower next time, by the talk test | existing line, existing buttons |
| 7 | Stuck lift, after if trained that day, else other | `stuckLiftReads` and `bestOption` | 3 sessions, loading week, not held by the plan | its first option | `stallMessage`, unchanged |
| 8 | Yesterday, or today well after the usual time, not logged; other | live reads | see the times above | log it, move it, or do the shorter one | "Tuesday's Push isn't logged. If you did it, tell me and your next weights follow. If not, shall we move it?" |
| 9 | New best, after | `computeSessionPRs`, only over an earlier record | today's session only, one, never a week later | what the next card does with it | "82.5kg for 8 on bench is your best set yet. Next time it's 82.5kg again, 8 on every set." |
| 10 | Every set at the top, after | `readSessionOn` (W) and the lift's next card | every prescribed set at the top, and the next card moves | the next number; ask for the effort answer if he gave none | "Every bench set hit 8. We go to 82.5kg next time." |
| 11 | Before a session | tomorrow's or today's **card** (`todaysCardWeights` for that date), last session's sets | * needs the lift, last time and an aim, else silence | the one number to aim for | "Tomorrow is Push. Last time you got 8, 8 and 7 at 80kg on bench. Aim for 8 on all three." |
| 12 | The week, Saturday; other | week's bests, weeks on plan | * a best, or the week on plan (three quarters). Never a bare "2 of 4" | an unsaid 4 or 7, else the next session's lift | "Three of four done and a best on squat. Next week, one more rep on row moves it up." |
| 13 | A block done, other | `toProgressPoint`, first and last session of each main lift | * a main lift up over the block, said within 3 days | what the next block changes | "Squat went from 80 to 87.5kg this block. The next one drops to sets of 5, starting at 90kg." |
| 14 | Protein low, other | `lowProtein` | 3 logged days under 80% | one easy change, no food named | existing line |

- **One session is an observation; a pattern is an offer.** 5, 6, 9 and 10 describe one session and only state what the
  plan already does next. Anything that changes the plan (1 to 4, 7) needs its pattern and is a button he taps. One bad
  night makes no finding, so no offer.
- **Why these (CSCS basis, to copy to BACKLOG):** two reps under the bottom is beyond ordinary set-to-set noise and is
  already the app's own line for taking weight off the next set. Rest is advised only where the log shows a short one:
  rest under about two minutes on a heavy compound is the best-supported cause of late-set rep loss, and without that
  evidence naming it would be an invented cause. Lift goals are most useful just before the session; recovery outranks
  progress because it changes what he should do today. A block is judged on its main lifts, because accessories change.
- **One number.** 5, 9, 10 and 11 read the finish card or the next card (`nextSessionLines`, `todaysCardWeights`), never
  the plan's printed weight. If that read fails, there is no finding.
- Circuits are left out of 5, 7, 9 and 10 by the existing readers.

**Buttons.** Offers keep theirs (`RECOVERY_CHIPS`, `stallChips`, "Trim today's session", "Move it"). A same-day `before`
carries "Open today's session" with "Short on time", "Something hurts" and "Can't today". The evening before: "Got it" and
"Can't tomorrow". Statements: "Got it". Every one but "Got it", "Open" and the time answers is sent as his words.

---

## 4. Profile, Reminders

- **How often: two levels.** *Around my sessions* (stored `light`): before, after, comeback and door open only.
  *Normal*: those, and up to three others a week. **Lots goes**: five a day contradicts the brief; a stored `lots` reads
  as Normal. A `light` the app set itself (`frequency_dropped_at` is there) reads as Normal: he never chose it.
- **Switches: keep the stored names, so every "off" he chose stays off.**

| Stored key | Now means |
|---|---|
| `workout_today` | Before a session: what to aim for |
| `load_clash` | a hard class next to leg day (one reason inside "before") |
| `session_feel` | After a session: the one thing worth knowing |
| `session_not_logged`, `missed_yesterday` | one row: a session that isn't logged (off if either was off) |
| `pattern_spotted` | Something worth changing (4 and 7) |
| `week_review` | My week on Saturday, when something moved |
| `block_review` | What a block did |
| `protein_short` | Protein low three days running |
| `comeback`, `door_open`, `coach_reply` | unchanged |
| `plan_week`, `meal_not_logged`, `beat_target` | gone from the screen |

- A new line at the top: "You usually train around 6pm, from your logs" (or "You told me evenings"), with the four
  answers to change it. Changing it is `screen only` for now; add it to `docs/coach-screen-parity.md`.
- The sentence about how many and how far apart comes from `coach-decide`'s own constants.

---

## 5. Earlier rulings this changes

Add one block to CLAUDE.md under his rulings, and a "REPLACED 22 Dec 2026" note on each older line.

> ### His ruling of 22 Dec 2026, coach messages (`docs/plans/coach-messages-that-coach.md`)
> - **A message has a real fact behind it, or it is not sent.** What the coach noticed, what it means, one thing to do.
>   The fallback sentence carries the fact too. Order: safety, recovery, misses or a stall, progress.
> - **One unanswered message stops the rest** on chat and phone until he replies, taps or trains. Only the comeback (3
>   quiet days) and "the door is open" (14) still go, once each, counted from the first planned session that went by
>   unlogged. Then silence.
> - **At most one before and one after a session, and three others in any seven days.** Timed by the usual training time
>   learnt from his logs (median of 3 or more, by weekday), else his answer to one question. Unknown is never assumed.
> - **The same point about the same lift is not made twice in 14 days** unless it changed (`coach-decide.ts pointSaid`).
> - Never a comment on form in a session, a diagnosis, or guilt. One decision for both surfaces (`coach-decide.ts`): never
>   a second copy.

| Ruling | Change |
|---|---|
| 4 Nov "Up to 3, spaced"; 6 Nov "Three levels"; 13 Nov three ignores turn it down | replaced (the brief names the first two; the third has nothing left to do) |
| 6 Nov "Hey Ashley" shape, widened 25 Nov | a greeting is optional |
| **7 Nov "The coach speaks first every day" (hello)** | **collides, not named in the brief: question 2.** Planned: ends. An empty chat still greets him, unsaved |
| 4 Nov meal and protein nudges | **collides, not named: question 3.** Planned: the evening nudges end; the three-day protein pattern stays |
| 13 Nov Saturday review | kept, when something moved |
| 13 Nov "plan the week" on Sunday | ends: it has no fact. He can still ask |
| 9 Nov birthday wish | kept; waits if one is unanswered, and lapses with the day |
| 26 Nov and 4 Dec "Feeling good for it?", four balanced answers | that question is what the brief rules out, so it goes. The three honest outs stay as buttons |
| 7 Sep and 1 Nov "how did it feel" asked in chat | ends: the summary's 1 to 10 asks it, and the coach may still ask in a conversation |
| 13 Nov weeks-on-plan message | folded into the Saturday week |
| 28 Nov a watch workout mentioned in the daily message | rides on the next message that goes; never one of its own |
| 13 Nov "3 quiet days" | counted from the first missed session |
| 25 Nov proactivity | the clash and pattern stay, inside the new limits |
| 17 Sep "all switchable, all on" | kept |

---

## 6. The build

M = mechanical builder. W = the stronger builder: words, engine reads and safety. Every new check is mutation-tested;
every step runs the checks that read its files. **Steps 1 to 4 change nothing he sees. Nothing from step 5 on reaches
`main` until Ashley has read the three transcripts.**

**1. The count and the ledger (M, small).** `coach_moment_log.detail` migration; `detail` on both writers and on
`action_data`; `coachShortLine` says why it failed; the opener's answer carries `by` and `why`; notification taps marked.
Files: migration, `gemini.ts`, `reminder-writer.ts`, `reach-out.ts`, `coach-reach-out/index.ts`, `chat-gemini/index.ts`
(opener block), `moment-log.ts`, `ChatAssistant.tsx`, `sw.js`, `native-push.ts`. Checks: `test:measurement` (missing
column, each reason distinct, Clear chat), `test:reach-out`. *May ship alone: it answers "how often and why" for the live
messages.*

**2. The decision (M, medium).** `coach-decide.ts`, `sync-shared-code.mjs`. No caller. `test:coach-decide` (about 70),
`test:usual-time` (about 30). Must fail when broken: each limit; each kind of answer; the block across surfaces; the
lapse base (Friday to Monday); evening-before edge at 8:59 and 9:00; learnt against answered for "not logged"; noon
stamps; one-stamp sessions; walk to work; weekday never answering for weekend; a clock-change week; a zone change;
`lots`; dropped `light`; point and state. Ask every hour of a boundary day, in London, New York and Sydney.

**3. The findings (W, medium).** `coach-findings.ts`, `coach-packet.ts`, pure over injected reads. `test:coach-findings`
(about 60): each row of section 3 just over and just under its threshold; rest advice only with a short gap; deload,
testing, break, late pregnancy, red flag, own workout, circuit; the number equals the finish card's and the next card's;
a failed read gives nothing; no sleep or heart field can enter the packet.

**4. The words and the checks (W, medium).** `coach-says.ts`, `reminder-writer.ts`. `test:coach-says`: every finding's
sentence passes its own checks, holds its fact, has one action, is three sentences or fewer; every finding with a part
missing returns null. `test:reminder-writer`: a corpus of refused lines (form, diagnosis, guilt, food, wrong number, fact
missing) and of good ones that must pass. `test:unprompted-claims`, `test:grounded-advice`.

**5. The server (M, medium).** `runReachOut` calls `decide`; live reads widened; reserve then re-read. Delete
`_shared/coach-moments.ts`; `NotificationSettings` and `REPLY_WAITING` move (used by `chat-gemini` and `reply-push.ts`).
`test:reach-out` rewritten; `verify:reach-out-function`; `test:functions-parse`; `test:auto-deploy`. The fake must record
what it was asked: every read names the person.

**6. The simulation (M writes, W reads), section 7.** Transcripts to Ashley. **Stop for his yes.**

**7. The app (M, large).** `ChatAssistant.tsx`: one effect calls `decide`; packet sent from here; finish and last-set
trigger; time question and "Got it" taken by the app; delete the hello, events, turn-down and `sessionCutoffHour`; the
button lights only for a real unread message (drop the feel and missed reasons, `ChatAssistant.tsx:1938`); `mode: 'moment'` in
`chat-gemini`; the sport card's gym time. Delete `src/lib/coach-moments.ts`, most of `coach-nudge.ts` and
`coach-opener.ts`, `moment-facts.ts`'s Home call. New `verify:coach-messages` in a real browser at phone size (finish,
one message, "Got it", reload, ask once, moved, swapped, offline finish), screenshots read. Rewrite or retire the hello
drivers; run every driver that starts the whole app, `test:bundle`, `test:no-dead-code`.

**8. Profile (M, small).** Section 4. `verify:reminders`, `test:profile-groups`, `test:app-tour`.

**9. The coach's own knowledge (W, small).** `chat-gemini` prompt: what a tap on each new button means, and that it may
be asked "why did you message me"; `_shared/app-decisions.ts` (three lines are wrong after this: how often, quiet days,
protein nudge); CLAUDE.md, BACKLOG, parity list. Exam cases for the new buttons, then an exam run on his machine.

**Order at release:** app merges; then `coach-reach-out`; then `chat-gemini`. Migration any time (step 1's column only).
Every order works: old server with new app reads the old keys; new server with old app says the three live-fact messages;
no `mode: 'moment'` means the fallback, which carries the fact. For a day or two a phone still on the old app may say an
old-style hello. The live reach-out function is older than `main` today, so step 1's deploy also brings it up to date.

---

## 7. The simulation

`npm run sim:coach-messages` (`scripts/sim-coach-messages.ts`), prints three transcripts and the tallies.
`npm run test:coach-month` runs the same thing and asserts. Seeded; made-up people; fixed clock.

- **Real parts:** a generated plan; the lifter and fake store from `scripts/sim-users/`; `todaysCardWeights`,
  `nextSessionLines` and every reader; `coach-findings`, `coach-packet`; **`runReachOut` itself at every whole hour for 28
  days**; the app's own `decide` call whenever the script opens the app or finishes a session. No writer, so every line
  read is a fallback sentence: the worst he can get.
- **People:** early (6am, Mon Wed Fri), evening (6:30pm start, 7:30pm finish, Tue Thu Sat), irregular (any time, 2 to 4
  days, one week off). Four weeks each, with last week's history in front so times are unknown at first and learnt later.
- **Written in:** a last bench set three reps short, once on short rest and once not; a lift stuck three sessions, then
  the same a week later; an all-top session; a best; one short night, then two; a session moved, one swapped, one
  deleted; a finish with the app shut at once; an ignored message; a lapse past 14 days; a clock change; a red flag.
- **Each line:** day and time, surface, kind, text, buttons, what he did next, whether it counts as answered. Each silent
  day says why in one word. Then per person: messages a week, before / after / other, longest unanswered run.
- **Run twice**, with question 1 both ways, so he can compare.

| # | Acceptance check | Named check in `test:coach-month` |
|---|---|---|
| 1 | Evening trainer, 9am | `evening-9am-says-nothing-about-today` |
| 2 | Finishes 7:30pm | `after-within-the-hour-names-that-session`, app open and app shut |
| 3 | 6am trainer | `early-heads-up-is-the-evening-before` |
| 4 | Time unknown | `asks-once-in-28-days`, `unknown-never-says-done-or-missed` |
| 5 | Ignored | `silent-after-unanswered-until-answer-or-comeback` |
| 6 | Last set three short | `short-set-names-lift-and-one-action`, both causes |
| 7 | Nothing notable | `plain-session-is-silent`, and a count of silent sessions above zero |
| 8 | Same stall a week later | `stall-once-in-14-days`; and `stall-again-when-the-option-changes` |
| 9 | Writer fails | whole run has no writer: `every-message-holds-its-fact`; plus a refused writer in `test:reminder-writer` |
| 10 | One bad night | `one-short-night-offers-nothing`, two nights do |
| 11 | Moved or swapped | `moved-follows-the-day`, `swapped-says-nothing`, `new-lift-is-named` |

Also over all three: never two unanswered; never over 3 others in 7 days; no sentence twice word for word; nothing on the
phone from 9pm to 8am. Transcripts are read in order by a person before anyone calls it done.

---

## 8. Questions for Ashley (three)

**1. You read the note after Monday's session but don't tap or reply. Should Tuesday evening's heads-up for Wednesday
still come?**
- A. No. Nothing until you tap, reply or train (your rule as written). Someone who never taps gets the after-session
  notes but almost no heads-ups.
- B. Yes. A note that asks you nothing isn't waiting for an answer. Still never more than one before and one after a
  session, and nothing else gets through. **Recommended.** Built as A until you say, one switch in the code; the transcripts show both.

**2. Today the coach says hello in the chat every day. Your new rule is a reason or silence. Which wins?**
- A. No daily hello. It speaks first only when it has something for you. **Recommended**, and how it will be built.
- B. Keep a short hello in the chat when you open the app. Never on your phone.

**3. The evening "log your meals" and "you're behind on protein" messages, which you asked for in November:**
- A. Stop both. Keep one message when protein has been low three days running, with an easy fix. **Recommended**, and how
  it will be built.
- B. Keep them, inside the three a week.
- C. Leave them as they are, every evening they apply.

## 9. Not in this plan

An iPhone notification; a message about a circuit's score or a run's rounds against last time; learning the time from the
calendar; changing the usual time by asking the coach. Whether the written messages sound like a coach is only known
from real ones: the count says how many got through, and he judges the words.
