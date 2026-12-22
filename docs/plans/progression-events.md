# Progression events (wave one, prompt 2): report and plan

**Status: report only. Nothing is built. Waiting for "build it".** 22 Dec 2026. Read from the code at `cf6ac9a`;
nothing was run against any database or in a browser.

## In plain words

The app has no single "stall", "missed session" or "too easy" moment. Each is two or three separate things.

| What you asked for | What the app really does | Do you answer it? |
|---|---|---|
| **Stall** | (a) At a new block, a main lift that did not improve is held at its last weight, with a note on the card. (b) The coach sends a message about a lift stuck at one weight for three sessions. | (a) No. (b) Only by replying in chat. |
| **Missed sessions** | (a) At a new block, if under two thirds of the last block was done, sets are not increased. (b) A card offers to repeat the week, keep main lifts only, repeat the block or start again. | (a) No. (b) Yes: a button, or the coach. |
| **Too easy** | (a) The card asks "That looked easy last time. Go up X kg or Y kg today?". (b) At a new block the app offers "Start heavier" or "Keep as is". (c) Weights also go up on their own. | (a) By a tap. (b) By a tap. (c) No. |

Three things matter for counting:

- **Some of this is recalculated many times.** The "looked easy" question is worked out again every time the screen or
  the coach reads today's weights. Counting there would count one question dozens of times. The plan counts it when it
  is actually drawn, and the database refuses a second copy.
- **Most answers are not kept anywhere you can read.** The "looked easy" answer and the "Move on" answers stay on the
  phone for a short time. Only "Start heavier / Keep as is" is already saved in the database.
- **Nothing about your weights, sets or screens changes.** This only writes a small note on the side. If the note
  cannot be saved, you see nothing.

### What each record holds

What happened, shown / accepted / declined, the plan week, the date, the exercise, and the numbers (kg, reps,
sessions). No words anyone typed.

### Found on the way (not fixed, not part of this job)

1. **A failed read can hold your sets.** At the start of a new block, if the app cannot read your past sessions, it
   counts them as zero and holds the block's sets as if you had missed everything.
2. **"Not now" in the coach is not remembered for block offers.** Saying no on the coach's card does not tell the
   Exercise screen, so the same offer can show there again. (From reading the code; not tested on screen.)

Both are small fixes for a separate job. I recommend doing the first one soon.

## Your decisions

**1. What counts as a "stall"?**
- A. **Both: the held weight at a new block, and the coach's stuck-lift message. (Recommended)** Why: one is the app
  acting and one is the app speaking, and you want to know whether each ever happens.
- B. Only the held weight.
- C. Only the coach's message.
- D. A, plus the weight-loss stall on Nutrition (it is a body-weight stall, not a lifting one).

**2. What counts as a "missed-session hold"?**
- A. **The held sets at a new block, plus the cards offered after missed sessions. (Recommended)** Why: these are all
  the app reacting to sessions you did not do.
- B. Only the held sets.
- C. A, plus the weight held after an unfinished session and the lighter weights after a break.

**3. What counts as the "overachiever bump"?**
- A. **The two places you are asked: "That looked easy" and "Start heavier". (Recommended)** Why: they are the only
  ones where you can say yes or no.
- B. A, plus every automatic increase (many more records, mostly ordinary progress).
- C. Only "That looked easy".

**4. "That looked easy" has two weights and no "no" button. How should it count?**
- A. **Bigger weight = accepted, smaller = declined, neither tapped before your first set = no answer.
  (Recommended)** Why: it shows whether the bigger jump is wanted, and keeps silence separate.
- B. Any tap = accepted, no tap = declined.

**5. Whose events are recorded?**
- A. **Everyone, with one sentence added to the privacy policy. (Recommended)** Why: it is a small note about numbers
  the app already holds, and with a dozen testers an opt-in would leave too little to read.
- B. Only testers who switched on "Help test the app".

**6. How long are they kept?** (Deleting your account removes them at once whichever you pick.)
- A. **1 year, like your tester reports. (Recommended)** Why: a lifting block is four weeks, so 90 days is only three
  blocks.
- B. 90 days, like tester activity.
- C. As long as the account exists.

One limit to know: the coach's stuck-lift message has no yes or no button. It can be counted as sent, and as
answered or ignored (the app already logs that), but not as accepted or declined without changing what you see.

---

## Technical plan

### The events

`event_type` and `action` are fixed lists. Under the recommended answers:

| `event_type` | Fires where | Actions | Once per |
|---|---|---|---|
| `stall_block_hold` | `checkForBlockReview`, after its save succeeds | `applied` | lift, plan, block |
| `stall_message` | chat row written for `pattern_spotted` / week review carrying a stuck lift; phone push taken | `shown` | lift, send date |
| `missed_volume_hold` | `checkForConsistencyHold`, after its save succeeds | `applied` | plan, block |
| `missed_repeat_week`, `missed_drop_extras`, `missed_repeat_block`, `missed_restart` | smart-blocks card drawn, or coach card created; answers inside the one controller | `shown`, `accepted`, `declined`, `undone` | plan, offer, week or block |
| `easy_ask` | the question drawn on the card; answer read when the first working set saves | `shown`, `accepted`, `declined`, `no_answer` | lift, the session that earned it |
| `heavier_offer` | the banner drawn; `handleLoadSuggestionConfirm` / `Decline` | `shown`, `accepted`, `declined` | suggestion row |

The smart-blocks `easier_week` offer is about tiredness, not one of the three, and is left out.

**Exactly once** is enforced by the database, not by the app: `UNIQUE (user_id, dedupe_key)`, where the key is
built only from the "once per" column plus the action. A second insert returns a duplicate error that the recorder
treats as already sent. This survives re-renders, reloads, two phones and resends. Block numbers and week numbers
restart on a new plan, so the key includes the plan's start date.

**Where "shown" is recorded** is where the thing is drawn, never where it is computed. `todaysCardWeights` is called
by the card, the program view, the next-session lines and twice by the coach, so nothing is recorded inside it or
inside `recommendNextLoad`.

**`easy_ask` once per earning session.** The question can reappear the next day if the session was not trained, so the
key uses the source session's date (`lastDate`), not today. That date has to be carried on `EasyAsk` (an added
field, read by nothing else).

**The coach's route for `easy_ask`:** the coach offers the same two weights through `propose_exercise_dose`. On
confirm, a weight equal to one of the open question's two is recorded with `source = 'coach'`.

**The phone push for a stuck lift** is written by the `coach-reach-out` function, so it needs the lift's id added to
the pattern the app sends ahead, and that function deployed. Without the deploy, only in-app messages are counted.

### What is stored, and which identifiers are stable

| Column | Type | Stable? |
|---|---|---|
| `user_id` | uuid, the profile id | Yes. One sign-in can hold several profiles (an old plan's), so "users" means profiles. |
| `exercise_id` | text, `^[a-z0-9-]+$`, nullable | Yes: `getExerciseId` (`exercise-db.ts:7307`) returns the catalogue's hand-written id. A name not in the catalogue becomes a slug of the name, stable only while the name is. |
| `plan_week` | int | Only within one plan; renumbered by a restart or a repeated block. |
| `plan_start` | date | Identifies the plan. |
| `occurred_on` | date, his local date | Yes. The dashboard's "per week" uses this, never `plan_week`. |
| `event_type`, `action`, `source` | text with `CHECK` lists | Fixed by us. |
| `weight_kg`, `proposed_kg`, `chosen_kg` | numeric(6,2) | Numbers. |
| `reps`, `sessions`, `done_count`, `planned_count` | int | Numbers. |
| `chat_message_id` | uuid, nullable | Joins a stall message to `coach_moment_log` for replied or ignored. |

Not stable, so not used: lift display names, smart-block key strings (they carry a print of the plan), block numbers
alone.

### Migration (not written yet)

- `progression_events`, `user_id uuid NOT NULL REFERENCES fitness_profiles(id) ON DELETE CASCADE`, `created_at`,
  the columns above, the unique key, an index on `(occurred_on, event_type)`.
- Row security on. **Two policies only**: owner `SELECT` and owner `INSERT`, both `owns_profile(user_id)`. No update
  and no delete policy. The moment log has four; this follows "add and read only".
- **Account deletion:** automatic. `delete_my_account` deletes the profiles and the cascade removes the rows.
  The two-year inactive deletion does the same.
- **Export:** add `{ table: 'progression_events', column: 'user_id' }` to `EXPORTED_TABLES` in `user-data.ts`.
- **Retention:** a new `prune_progression_events()` with its own nightly schedule, copied from
  `20261126120000_tester_retention.sql` (no one signed in can run it). Its `DELETE FROM` will trip the automatic
  deploy guard, so the merge needs `Allow-Destructive-Migration: <file name>` once those deploys are switched on.
- **Privacy policy draft:** one line under what is kept, and the retention sentence.

### How a write behaves

One small module, `progression-events.ts`. Every call is fire-and-forget: callers never await it and it never
throws.

- Each event goes into a phone-side outbox first (`localStorage`, capped at 200, oldest dropped), then sends.
- **Offline:** stays in the outbox; retried on reconnect, on app open and with the next event. The date is the one
  when it happened.
- **Before the migration exists:** the same. Events wait and send once the table is there (up to the cap).
- **Already recorded:** dropped from the outbox.
- **Refused by the database:** dropped, one console warning.
- **Sign-out or account switch:** `clearThisPhone` (`auth.ts:418`) already removes it.
- It is not added to the "didn't save" indicator: that would change a screen.

This is stronger than the moment log, which drops an event it cannot send (`moment-log.ts:41-78`): gym signal is
exactly when these fire. It is a deliberate exception to "every write succeeds or says it did not", as the moment log
already is.

**Order:** run the database step before or with the merge. Until then "Download my data" would list this table as one
it could not read.

### Dashboard query (not run: no database from here)

For the Supabase SQL editor. It only reads.

```sql
select date_trunc('week', occurred_on)::date                as week_starting,
       event_type,
       count(*) filter (where action = 'shown')             as shown,
       count(*) filter (where action = 'applied')           as applied,
       count(*) filter (where action = 'accepted')          as accepted,
       count(*) filter (where action = 'declined')          as declined,
       count(*) filter (where action = 'no_answer')         as no_answer,
       count(*) filter (where action = 'undone')            as undone,
       count(distinct user_id)                              as people
from public.progression_events
group by 1, 2
order by 1 desc, 2;

-- Stuck-lift messages: replied to, tapped or ignored (needs the measurement table).
select date_trunc('week', e.occurred_on)::date as week_starting,
       coalesce(m.answer, 'ignored or not yet answered') as answer,
       count(*) as messages
from public.progression_events e
left join public.coach_moment_log m
  on m.chat_message_id = e.chat_message_id and m.user_id = e.user_id
where e.event_type = 'stall_message'
group by 1, 2
order by 1 desc, 2;
```

### Checks to write, each to be mutation-tested

`test:progression-events` (new):

| Check | Mutation that must fail it |
|---|---|
| Same thing fired twice gives one key; different week, lift or action gives another | drop the plan start from the key |
| Recorder returns at once and never throws when the insert hangs, rejects or errors | await the insert at a caller; remove the catch |
| Offline, missing table, duplicate, refused: kept or dropped as listed above | drop on offline; keep on duplicate |
| Outbox capped at 200 | remove the cap |
| Payload holds only the listed columns, no free-text field | add a `note` |
| Every catalogue id matches the column's pattern | add an id with a space |
| Each call site fires with the right type and numbers (behavioural, with a fake store) | remove each call site in turn |
| Nothing is recorded from `todaysCardWeights` or `recommendNextLoad` | add a call there |
| A block hold whose save fails records nothing | record before the save |

`test:rls-local`: owner can add and read; another person and a signed-out caller cannot read or add; nobody can
update or delete; deleting the profile and the account removes the rows; the prune removes only old rows and is
refused to signed-in callers. Its policy count (`test-rls-local.mjs:346-358`) needs a two-policy category.
`test:user-data` and `test:auth-and-rls` §8b then cover export, cascade and row security from the files.

`verify:progression-events` (new, real browser): the "looked easy" question drawn, reloaded and picked writes one
`shown` and one answer; a smart-block offer tapped on screen and in the coach writes one of each; with the table
missing, the screens are the same and no error shows.

### Proof that prescriptions do not change

1. The recorder imports no plan, load or progression module, and every call site ignores its result. Both are checks.
2. The generated plan for the quality grid is compared byte for byte before and after.
3. For block review, consistency hold, today's card weights, the smart-blocks controller and the re-forecast: the same
   inputs give the same output with the recorder working, throwing and missing. The only allowed differences are the
   added `lastDate` and lift id fields.
4. The existing gates run unchanged: `test:block-review`, `test:block-consistency`, `test:load-suggestions`,
   `test:smart-blocks`, `test:progression-rules`, `test:forecast-holds`, `test:reforecast`, `test:bundle`,
   `verify:easy-ask`, `verify:smart-blocks`, then the full sweep before merge.

No sets, reps, weights, rest or exercise choice are touched.

### Deploys when built

Frontend on merge; the migration (`db:push-both`, his); `coach-reach-out` for phone-delivered stall messages only.

---

## Appendix: evidence

**Stall**
- Block hold: `src/lib/block-review.ts:80` (the rule), `:148` (`checkForBlockReview`: only week 1 of a later block,
  once per lift by `block_hold_note`), `:190` (the note); called at `src/App.tsx:1849` on app load. No answer is taken.
- Stuck lift: `src/lib/coach-patterns.ts` (`stuckLifts`, three sessions), `src/lib/progression-options.ts:140`
  (`readProgression`), `src/lib/progression-reads.ts` (`stuckLiftReads`). Read by the coach's facts every turn
  (`src/components/ChatAssistant.tsx:3401`, model may or may not mention it: not countable) and by the reach-out
  (`src/lib/dashboard-data.ts:833`, `src/lib/days-ahead.ts:136`).
- Sent: chat row at `ChatAssistant.tsx:2058-2073`; phone at `supabase/functions/_shared/reach-out.ts:415`.
- Chips: `src/lib/stall-words.ts:44` (not yes/no in two of three cases).
- Nutrition's weight-loss stall (option 1D): `src/hooks/useFatLossTrend.ts:91`, `ChatAssistant.tsx:10294`.

**Missed sessions**
- Volume hold: `src/lib/block-consistency.ts:115`, `:142`; called at `App.tsx:1862`. No answer is taken. Guarded once
  by the note on the week.
- The failed-read defect: `block-consistency.ts:72` returns 0 on an error.
- Offers: `src/lib/smart-blocks.ts` (`readBlockEnd`, `readMissed`, `pickOffer`); one controller,
  `src/lib/smart-blocks-controller.ts:387` (`confirm`), `:433` (`decline`). `plan()` is cached and called on every
  card redraw, so it is not the place to record "shown".
- Screen: `src/components/exercise/SmartBlockOffer.tsx`. Coach: card built at `ChatAssistant.tsx:6930-6940`, confirmed
  at `:10441-10449`. "Not now" at `:11330-11345` calls only `readiness?.decline()`, never `smartBlocks.decline`.
- Other holds (option 2C): `src/lib/progression-engine.ts:386` (`sessionHoldReason`), `:711-721` (unfinished),
  `:763` (hard or short); `src/lib/layoff.ts` (after a break). These are recalculated on every read.

**Too easy**
- The question: `progression-engine.ts:816-833` (recalculated on every read), drawn at
  `src/components/exercise/ExerciseRow.tsx:425-446`, gone after the first working set.
- Answer: `src/components/exercise/TodayPanel.tsx:1185-1196` (`pickEasyStep`, phone only, that date only),
  `src/lib/todays-card-weights.ts:768-792`.
- Coach: told the question and the pick (`src/lib/coach-load-source.ts:190-192`); changes it only through a dose card.
- Start heavier: `src/lib/load-suggestions.ts:111` (check), `:215` (confirm), `:241` (decline); shown at
  `App.tsx:3633-3640`; saved in `load_suggestions` with status and times. Screen only.
- Automatic increases: `src/lib/reforecast.ts` (`applyReforecast`), `App.tsx:3121-3160`, line with Undo;
  `progression-engine.ts:836-850`.

**Readiness** is a tiredness check, not one of the three.

**Storage patterns**
- `supabase/migrations/20261113120000_coach_moment_log.sql`, `src/lib/moment-log.ts`, `scripts/test-measurement.ts`.
- `supabase/migrations/20261126120000_tester_retention.sql`, `20261201120000_delete_my_account.sql`.
- `src/lib/user-data.ts` (`EXPORTED_TABLES`), `scripts/test-user-data.ts` §3.
