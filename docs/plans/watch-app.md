# A watch app for the Galaxy Watch (plan for Ashley to evaluate, 27 Nov 2026)

His question (27 Nov 2026), after a test walk logged time only: can the app show live heart rate from the watch while a
workout runs? Answer: yes, but only with an app ON the watch. Samsung hands a phone app the watch's readings late,
through Samsung Health and Health Connect; only an app running on the watch can read the heart sensor live (Google's
Health Services on Wear OS: heart rate about once a second during an exercise). The watch app then sends the readings
to the phone app over the watch's own Bluetooth link (Google's Data Layer). Nothing here is started.

Sizes: S about half a day, M one to two days, L a week or more of building, plus his test sessions.

## What has to be true before any of it works (facts, not choices)

- **The watch app is the same app as the phone app to Google**: same app id (`uk.co.personaltrainerapp`) and signed with
  the same key, or the two cannot talk. It lives beside the phone app in the same project and goes in the same Play
  Store listing as a watch version.
- **It is built and tested on Ashley's computer only**: Android Studio, the Galaxy Watch 7 in developer mode with
  Wi-Fi debugging, the phone app installed. This cloud session can write the code but cannot build it or run it on a
  watch (no Android toolkit here, no watch). Every step ends with a short test he does with the watch on.
- **Android only.** An Apple Watch app is a separate project in a different language; not in this plan.
- **No new data leaves the phone.** The watch sends readings to the phone app; the phone app logs the workout exactly
  as today (the same log, the same summary). No new database table, no new server function. The privacy page gains
  one sentence.

## The steps

### W1. Live heart rate from the watch (L)

- **What you get**: start a walk or run on the watch app; the phone's running workout shows your heart rate and zone
  live, the same tile a chest strap fills today. End on the watch or the phone; the summary and the log are the ones
  you already have, with the watch's readings in the graph.
- **Steps**: (a) the watch app: one screen, Start / End, the clock, heart rate; it starts an exercise with Health
  Services and sends each reading to the phone. (b) the phone app: a small listener (the same kind of native piece as
  the step counter) that feeds those readings into the live store the strap uses, so the card, the zone and the
  summary need no change. (c) the readings are kept on the watch until the phone has them, so a phone left in a
  locker still gets the whole workout afterwards. (d) checks for the phone half here; a test script for his watch.
- **The risk**: Samsung's own limits on a third-party watch app (battery saving stopping it in the background, how
  often it may send). W1 exists to find these out before anything bigger is built on top.
- **From you**: test sessions with the watch, and decision 1 below.

### W2. The workout on the wrist (M)

- **What you get**: the watch shows what you picked on the phone (Walk, Run, Assault bike...), the clock, heart rate
  with its zone, and steps on foot. End on the watch, then one tap for the zone or effort, and it is logged.
- **Steps**: the phone tells the watch what was started; the watch's own steps, distance and calories come with the
  readings (better than the phone's count when the phone is not on you); the End and effort tap on the watch are
  sent to the phone, which logs it.
- **From you**: decision 2.

### W3. Today's lifting session on the watch (L)

- **What you get**: today's session as a list on the wrist, a tick per set, the rest timer with a buzz when rest ends,
  heart rate throughout. The phone app holds the plan and the log; the watch only shows and ticks.
- **Steps**: (a) the session list and a tick per set, sent to the phone, which saves the set as a tap on the phone
  does; (b) the rest timer with a buzz; (c) what happens when phone and watch disagree (the phone always wins).
  Each is its own release.
- **From you**: decision 3, and whether to do W3 at all before the app has users.

## Decisions that are yours

1. **Where a workout starts.** (a) On the watch only, the phone shows it when open. (b) On the phone, and the watch app
   opens itself. (c) Either. **Recommended: (a) for W1, (c) by W2.** Starting on the watch is the most reliable way to
   get the watch's sensor running; making the phone wake the watch app is where Samsung's background limits bite, so
   W1 finds out first.
2. **What the watch screen shows during cardio.** Recommended: the clock, heart rate with its zone, steps on foot,
   and End. Nothing that needs reading mid-stride.
3. **The watch's screen for lifting (W3).** Recommended: one exercise at a time, its sets as ticks, the rest timer
   with a buzz, and no weights typed on the watch (the phone's prescription is ticked as done; a different weight is
   changed on the phone).

The training side is unchanged: zones describe a workout, nothing is prescribed by heart rate, and no zone shows with
a health condition, pregnancy or no age.

## Recommended order

Your phone test of today's build first (live steps, strap, watch report). Then W1 on your go-ahead; W2 only once W1
holds up on your watch for a week of real walks; W3 last.

## Sources

- Health Services on Wear OS, recording an exercise: https://developer.android.com/health-and-fitness/health-services/active-data
- The Data Layer (same app id and signing key on watch and phone): https://developer.android.com/training/wearables/data/overview

## Built, 27 Nov 2026 (his "Go in the watch with your recommendations")

His vision, the same day: "Track workouts steps and heart rate. On a weight workout see 'next exercise 3x10 bench press
@100kg' then start rest from watch, start next set." W1, W2 and W3 were built together, on the recommendations above:
a workout starts on the watch (decision 1a); the cardio screen holds the clock, heart rate and zone, steps on foot and
End (decision 2); the lifting screen is one exercise at a time, no weight typed on the watch (decision 3).

- **The watch app** (`android/wear`, Java, plain views; same app id and key as the phone): Home lists today's session
  (once Exercise has been opened in the phone app that day) and Walk / Run / Bike / Other. Cardio: the clock, "♥ 142 · Zone 3", steps and km on
  foot, End tapped twice, then "Mostly zone 3 · Steady · Log it" or Easy / Steady / Hard. Lifting: "NEXT · Barbell
  Bench Press · 3 × 10 @ 100 kg · Set 2 of 3 · ♥", **Set done · rest 2:00** ticks the set and starts the rest, the
  rest counts down with what comes next, buzzes once at the end, **Start next set** (also ends it early), then the next
  exercise, then Session done. Health Services records heart rate (about once a second), steps, distance and calories
  in a foreground service, so it runs with the screen off. Everything the watch sends waits in an outbox until the
  phone takes it.
- **The phone app**: a listener that keeps what the watch sends until the app opens; the app then puts heart rate into
  the strap's store (live beside the gear and on the running card, "Heart rate live from your watch", and in each
  session's figure, graph and zones), shows a watch cardio workout running, logs it when ended on the watch (once, with
  the watch's steps, distance and calories), and saves each watch set by **pressing the row's own tick** on Exercise,
  so the weight, checks, rest and records are the phone's. A set it cannot save in one tap is said under the heading,
  with Dismiss. The phone sends the watch today's session from the rows Exercise draws (today's weights) and the
  zone maximum only where the phone shows zones.
- **One limit, named**: a set ticked on the watch reaches the phone's log when the app is open on Exercise (Android
  pauses the app's screen in a pocket). Until then the watch keeps count and the phone keeps the sets waiting.
- **Checks**: `test:watch-app` (52 checks: the payload, the events, the two sides agreeing on paths, keys, zones and
  heart rate range, the settings; 14 mutations, 13 caught, 1 equivalent) and `verify:watch-sets` (16 checks on the
  whole app as the phone app; 5 mutations, 5 caught).
- **NOT PROVEN**: none of the watch code has been compiled (Google's Android libraries are blocked from the cloud
  session) or run on a watch. Next: his machine builds it, fixes any compile error, installs it on the Galaxy Watch 7,
  and he tests a walk and a lifting session.

**27 Nov 2026, on his machine (relayed):** both apps compiled first time with no changes, installed on his phone and Galaxy Watch 7 (SM-L310, Wear OS 6); he tested and said "it worked". Still to learn from real use: which screens he tried, and how the watch behaves over a long session with the screen off.

**27 Nov 2026, the look (his "the watch needs to look more high end"):** every screen redrawn in the app's own colours, fonts (Space Grotesk, a monospace for numbers) and icons, with a ring round the edge for sets, rest and the heart rate's zone. Mock-up: `docs/design/watch/watch-look-2026-11-27.png`. Needs a rebuild of the watch app on his machine.

**27 Nov 2026, the lifting flow (his words: "next exercise up is ..., Log set, Next set, Start rest timer, Next set, Next exercise"; his ruling "One tap, with options"):** the lift screen says "NEXT EXERCISE UP" on a new exercise and "NEXT SET" on the rest of it; **Log set · rest 2:00** saves the set and starts the rest in one tap; the rest says what comes next ("Then set 2 of 3 · Bench Press", or "Next exercise up: Cable Row · 3 × 10 @ 60 kg") with **Next set** or **Next exercise**; and **Next exercise** on the lift screen and mid-exercise on the rest moves on early. A move-on is kept on the watch only: nothing is sent, so the phone's list keeps those sets open. The decisions live in `LiftFlow.java` (plain Java), which `test:watch-flow` compiles and plays a session through with the JDK (16 checks); `test:watch-app` holds that the screens draw what it decides (10 mutations across both, 10 caught after one check was added). Picture: `docs/design/watch/watch-lift-flow-2026-11-27.png`. NOT on his watch yet: his machine rebuilds the watch app. **Still weak, named:** the watch gets today's session only once Exercise has been opened in the phone app that day.

**27 Nov 2026, the gym-floor review (his "This has to be best in class ... think how a user would want to use it in the gym"):** five gaps found by walking a session with the phone in a locker, chalky hands and a sleeping screen; four built as clear rights, the fifth asked. (1) **The week ahead rides with today**: every open of Exercise also sends the next six days' sessions at the plan's own weights, rest days included, and the watch picks today's by date. (2) **The rest runs in the workout service**: a partial wake lock for its length, a short buzz 10s before the end (rests of 30s or more), a long one at it, screen on or off; the workout notification counts it down; −15s / +15s on the rest screen. (3) **Undo set N** on the rest screen: the watch holds its count down until the phone has deleted the set (the receipt's own delete, asked twice), and a set undone before the phone saw it is never saved. (4) **All exercises**: take them in any order (the bench is taken); a picked one comes first until done. (5) **His ruling "Adjust reps and weight"** (reverses decision 3): the plan's reps and weight are chips; a tap opens − / + and the bezel, by the implement's notch; the watch sends a number only where he changed it, and the phone types it into the row's boxes before pressing the tick. Checks: `test:watch-flow` 30 (runs LiftFlow), `test:watch-app` 81, `verify:watch-sets` 25; 25 mutations, 25 caught. Picture: `docs/design/watch/watch-gym-floor-2026-11-27.png`. NOT on his watch yet.

**27 Nov 2026, planned cardio on the wrist (his "plans integrate well" with the watch, continued on his "continue on whatever is next without stopping"):** a cardio session on the plan ("Assault Bike Rounds · 4 × 3 min hard · 1 min rest", "Easy jog · 20 min") is sent with today and with the week ahead; the watch's home shows it with "Start intervals" / "Start session"; the workout service runs it: WORK / REST over a countdown of the round and "Round 2 of 4" / "Next: round 3 of 4" (a steady session counts its minutes down under its effort), heart rate and zone, steps on foot; it buzzes long at each work, twice at each rest, 3-2-1 before work after a rest of 10s or more, and a long double at the end, all with the screen off (the CPU held for the session plus a minute). End logs it under the plan's own activity name, so the phone marks the day done. The timing is `IntervalFlow.java` (plain Java), which `test:watch-flow` runs. A "today's change" made on the phone's card (fewer rounds) reaches the watch too (one store, read by both). Picture: `docs/design/watch/watch-planned-cardio-2026-11-27.png`.

**10 Dec 2026, phone and watch in step (his report: six ways they disagreed; the lead's ruling, the phone is the session and the watch its remote).** One shared start and a measured clock difference (a round trip, answered by the phone's native side) for every timer and rest; redraws on the count's own second on both; a weights start on the watch starts the phone's session; sets pending on the watch until the phone says saved, resent under their own id, applied once; the phone's inbox emptied only after the app applied each event; the Exercise list kept live on every tab in the phone app while a watch is in use, so swaps and additions reach the watch and its sets save anywhere. `android/wear/.../WatchSync.java`, `src/lib/watch-sync.ts`, `test:watch-sync`, `verify:watch-sets` §11, his test `docs/handover/watch-sync-test.md`. BACKLOG has the causes. NOT on his watch yet: needs a phone and watch rebuild.

**23 Dec 2026, the real app run and drawn on a computer:** `npm run test:watch-real` runs the watch app itself (its screens, services, phone listener and tiles) at 44 mm, 40 mm and the largest text setting, lives through workouts that are left, killed, tapped twice or run past midnight, and measures every screen. It needs the Android SDK (`ANDROID_HOME`) and says INCONCLUSIVE without it. What it stands in for, and so cannot prove: Health Services (heart rate, GPS, and what it does with a workout whose app was closed), Bluetooth, vibration, Samsung's ambient mode, battery, and Android really closing or restarting the app. Those are his real watch's: start a run, force-stop the app from the watch's Settings, open it again.

**31 Dec 2026, redrawn (his "Build A"):** `docs/plans/watch-edge-button.md`. It replaces the looks above; what the watch does is unchanged except that a number is logged from the screen it was changed on and a new lift is announced in the rest.

**The same day as the real app's first run (23 Dec 2026), the watch and the phone joined:** `npm run verify:watch-joined` runs the watch's own store, link, set log and rules (`.tour-harness/wrist/`, compiled as they stand with only the clock swapped) against the whole phone app, each passing the other the real notes and events. It needs a Java compiler and says INCONCLUSIVE without one; `WATCH_SEED=1,2,3` runs other random sessions, `WATCH_PARTS=C` one part. It has no watch screens and no Bluetooth. Since 24 Dec 2026 ten random sessions (the plan's and his own, ended live or found the next day) are held to an account of their own whenever both sides are quiet: an odd number is found the next day, 100 and over is a workout of his own. `npm run test:watch-late` holds the same rules by name in seconds.
