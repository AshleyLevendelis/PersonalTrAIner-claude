# One short health and training screen in setup (plan, 25 Dec 2026)

**His ruling, 25 Dec 2026: "Yes, add the screen to setup"** (asked one question, with my recommendation, after the
research report scored health screening 5.5 of 10). It narrows two rulings of 14 Nov for this one screen: "setup should
get shorter" and "fold into injuries, no new question". The five condition taps stay on the injuries card.

**The GP and 999 message below is approved: his ruling, 27 Dec 2026, "Yes, use that GP message as written".** Use it word
for word. The clearance button and its question, and the could-not-read and could-not-save lines, are approved too: "Yes happy", 28 Dec 2026. Any
other new medical wording is still his to sign off before it ships.

## The screen (right after the injuries card, before kit)
Title: "Quick check before I plan anything"
1. **"Do you ever get any of these?"** Chest pain or tightness / Dizzy spells or fainting / Out of breath more than the
   effort explains / None of these. Must be answered. It is safety, so no Skip and never a default: an answer not given
   is "not known", never "none" (the HEALTH_NOT_READ rule).
2. **"How often are you training right now?"** Not at the moment / Once or twice a week / Three times or more. Must be
   answered.
3. **"Do you play a sport or go to classes?"** (optional): a sport typed or picked, its days, and Hard or Easy. Empty is fine.

If any symptom is ticked, under it: "Please see your GP before you start training, and don't push through any of these. If you get
chest pain that doesn't go away, call 999. Until your GP has said you're fine to train, I'll start you with easy walks."

## What each answer does (CSCS mine; ACSM pre-participation screen: active now, known disease, symptoms)
- **A symptom ticked**: nothing is diagnosed and nothing is refused. The plan is the existing walking start, easy effort,
  no strength circuit, no intervals. Profile and Exercise show "My GP says I'm fine to train", which offers the rebuild
  to the plan their other answers earn. Stored as asked, with the date. The coach is told and may not lift it by chat
  without the same tap.
- **Not training now**: experience still picks the exercises; weekly sets start lower for the first block and hard
  cardio waits. With one of the five conditions as well, the GP line shows and hard work stays at 7 out of 10. No walking
  hold: UK guidance does not ask for clearance for stable conditions.
- **Training three times or more**: no change from today.
- **Sport**: the existing `otherSports` answer and its hard-day rules, asked instead of waiting to be volunteered.
- Food is not changed.

## The build
1. Migration (his to run): symptoms, symptom date, cleared date, current training; written through the retry helper,
   read with `select('*')`; every reader of the profile table grepped, the coach's server included.
2. One card holding three slots, in setup's own row and chip components; the summary lists each; Profile edits each.
   Existing users are asked nothing; Profile shows them as not answered.
3. Engine: one reader for "waits for a GP" used by generation, every rebuild, swaps, adds, own workouts, the workout
   designer, watch cardio and the coach. A hold that one road forgets is worse than none, so the check walks every road.
4. Coach: the safety record carries it. `onboarding-chat` and `chat-gemini` deploys.
5. Checks: the card in a real browser, a symptom plan on every road, clearing it, the not-known state, all broken on
   purpose; `measure:personas` before and after. Then an independent review.

Built after the weekly-volume wave of plans-to-nine lands, on top of it: both change the first block.

## As built (27 Dec 2026)
| Road | How it is held |
|---|---|
| Generation, first plan, restart, the flat base week | `isStartingOut` asks `waitsForGp`; `generateMesocycle` ends in `walksOnly` |
| Every rebuild (Profile offers, injury, kit, ceilings, days, goal, weight basis, ease-offs, plan update, repeat a block) | `rebuildAgainstProfile` ends in `walksOnly`, placed, moved and owed sessions with it; not read: refuses |
| Whatever is stored (failed rebuild, Undo, offline week, another phone) | App hands every screen, the watch and the coach `planUnderGpHold` |
| Swap, add (screen and coach), his own workout's picker, the designer | `swapHardStop`, the one stop they all ask |
| Own workouts: start, put on a day, chat card, one left open | `planStopsOn`, `ownWorkoutStopAtApply`, `OwnWorkoutDay` / `OwnWorkoutNow` |
| Watch: today, week ahead, his own workouts, a circuit start | the held plan; none of his own sent; `waitsForGpById` in the timers |
| Coach cards: session kind, rebuild, train today, cardio, shorten, readiness, block decision, plan update, volume, own workout, circuits | `gpGated` in `offerWordsProblem` (server and phone), again when the app offers, again at Apply |
| Conditioning week, interval timer under a coach reply | `conditioningTurn` and its two siblings; no timer button |
| Coach's own words | the safety record's "WAITING FOR THEIR GP" line (model behaviour: the exam's to judge) |
| Block and plan-update offers on Exercise | not drawn |

## After the independent review (27 Dec 2026)
THE PROPERTY: while a sign is ticked and not cleared, nothing in the app may prescribe or start strength work, intervals or
hard cardio; an unreadable answer is "not known", never "none"; an answer is never lost or overwritten by an older one.

**The check sits in the lowest shared functions, not at the call sites.** `startSession`, `startRound` / `startCountdown` /
their resumes, `saveOwnWorkout` (a live one is saved finished), `setPlanOnDate`, `startRecording`, `planSessionKindToday` and
`confirmSessionKindToday` each ask `waitsForGpById` or the reader. Nothing noted yet is held. `scripts/gp-roads.ts` reads the
code and lists every function that writes a session, opens a live one, starts a round or replaces a day (116 today);
`test:gp-hold` §9 fails on a new one that neither asks nor is named with how it is held.
- **A walk is a closed list of names** (`WALK_NAMES`) at effort 4 or under, never "any name with walk in it".
- **A workout already running when he ticks**: its sets stay, it closes as finished short, no Continue.
- **Left alone, on purpose**: timers he sets up himself on Tools, and the watch's own cardio list. His own tools, not
  prescriptions. A round given by the plan, the coach or a saved workout is a prescription (`startRound(config, 'plan')`).

**Two phones** (`gp-hold-store.ts`): an answer carries when it was made (`health_symptoms_at`, `current_training_at`). A kept
answer is laid over the server's, or sent, only when newer; a tie or an unreadable time keeps the hold. A clearance names the
tick it answers (signs, day, moment) and clears no other. Sending reads, writes only over the answer it read, and reads again.
A phone that could not keep it says so.

**The coach's own words** (`gp-hold-scope.ts`): on a held person the server takes out a sentence giving sets by reps, a load,
rounds, intervals, a run, a class or a lift, or saying he is cleared, and says the app's held line; the facts that contradict
it are not sent; the app's own "how long / how often" recommendations stop too. `test:gp-hold-coach`, 84 lines that must go
and 80 that must stay. When in doubt it goes ("The gym will still be there in a fortnight" is lost). The reminders read the
hold off the profile row and send only protein, birthday and the red-flag check-in.

**Clearing**: the tap asks once, then notes it; dated the later of today and the tick. Health check shows it with an Undo that
puts the hold back. Held since setup, or 21 days or more: the restart road (week 1, testing week). Less: rebuilt in place.
"Leave it as it is" leaves a line on Exercise and Health check for as long as walks are ahead. The offer names days only.

**How often he trains now** (CSCS): "Not at the moment" holds block 1 at three sets / two, its lighter week at about two thirds of
that, and block 2 climbs by a quarter a week at most to the full plan. "Once or twice a week" with four or more lifting days
holds accessories at two sets in weeks 1 and 2. **With three days or fewer it changes nothing, deliberately**: three full-body days
is one more than he does, and the testing week is already light. Every other cap binds first. Never asked and "Three times or
more" are byte-identical to before (80 varied people).

**The words, approved 28 Dec 2026 where they touch health**, all in one place, `GP_WORDS` in `gp-hold.ts`, plus the week name "Easy walks"
in `gp-walks.ts`. The GP and 999 message itself is approved and unchanged.

## After the second review (27 Dec 2026)
**One answer to "what is on this date"** (`session-move.ts sessionForDate`, with `gp-held-day.ts`). While he is on walks a day gone by
keeps its lifting as a record where it is, and is marked; the resolver, "Train anyway" and the coach's "train today" turn a marked
day into an easy walk on today or any later date, whatever brought it (a missed session done today, a move made before the tick,
a placed session). A marked session has no Move and no "Do it today"; the coach's move card is refused in the approved words. The
mark is a symbol: never saved, put on again each time the plan is read. Today's card never draws a set row: sets he had
done read "2 sets done".

**Walks last until his yes** (`gp_walks_since`, a new column in the same unapplied migration): the day they began, ended only by his
yes to the training plan. Never read off what is stored, so an older app or a failed save cannot bring lifting back. The save that
makes the stored plan walks is tried again on every open and return to the front. Between his GP's yes and his own, a change to
the plan is answered with the way to get the plan first.

**A tick made now always holds**; times are compared only for an answer kept and sent late. "None" made now over a tick this phone
had not read keeps the hold and shows the tick. An answer is written on the phone before it is sent; one given while an older one
is on its way is never dropped by it; Undo ("keep me on easy walks") refused by the database is kept too.

**Another phone's answer** is read as the app opens, and on coming back to it (visible, focused or online), at most once a minute; a
read that failed is asked again after five seconds. A session in progress closes with its sets.

**The coach's words are an allow list** (`gp-hold-scope.ts`). A sentence stays only if it is about easy walking, food, sleep, rest, why he
is on walks, or a past session with its day. A sentence naming a sign must send him to his GP or 999, tell him to stop, ask, or say it
is what he ticked. Emergency words win. HONEST COUNTS on lines written before they were run, by the last builder: 8 of 40, 7 of 30 and
2 of 20 harmful ones got through the first time, and 4, 4 and 1 of as many harmless ones were taken out. All are fixed and in the
corpus (295 out, 301 kept), and a fresh round would still find some: it is a net behind the prompt, not a proof.

**Left as they are**: a coach reply already on its way when he ticks is shown as it was written (its cards and timers do nothing); the
sheets that edit a saved workout still open while he waits (nothing can be added or started); a paused plan on a walk day shows no
"Plan paused" card on Exercise, for anybody on a walking plan (Profile has Resume).

## After the third review (27 Dec 2026)
- **Help is never taken out of a held reply.** A sentence that sends them to 999, 111, A&E, a GP, midwife or maternity unit, says a thing needs
  checking, or tells them to stop, stays whole, alone or beside work. With work in the same sentence the help stays and the work goes; where
  the two cannot be parted the full approved GP and 999 message is said. When their own message tells of a sign (bleeding, the baby moving
  less, a racing heart, chest pain, fainting, breathlessness, a swollen calf, "still there") the walks line never answers alone: the
  app's ruled symptom words stand first, the pregnant ones for her. The gate puts 23 app safety lines through both server passes, him
  and her. HONEST COUNTS, three fresh rounds: 1 of 30, 3 of 20 and 2 of 15 help sentences were lost the first time; none now.
- **A sign that comes back**: once cleared, Health check asks again from nothing.
- **Freed on another phone**: this one takes that phone's plan with the answer, offers nothing, and never builds over it (any rebuild asks
  first while he is on walks). Unsent changes to his walks are dropped with them.
- **His yes** refused by the database is kept and sent later, and the plan he is shown is the one built.
- **A failed read asks again by itself** (5, 10, 20, 40, then 60 seconds), only in front.
- **Sign-up before the migration** drops the seven columns together, one retry.
- One verb, "Build". The missed card says only that. A session the hold closed offers no cool-down and no separate workout, and says the
  held line. The GP message comes before the week's note, and a typed sign's message sits under its question.
- **New words, not medical, for sign-off**: "Your training plan was already built on another phone, so that's the plan here now. Make your
  change again and I'll build it in.", "Build my plan", "Building...", "Your plan is built".

