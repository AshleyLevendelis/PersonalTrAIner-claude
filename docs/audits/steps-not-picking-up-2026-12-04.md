# Steps not picking up from the watch (his report, 4 Dec 2026)

> "I noticed the steps aren't picking up from my watch again. What's going on there?"

## How a step count reaches the screen

| Where he sees it | Where it comes from | When it is read |
|---|---|---|
| Home's steps ring | Health Connect's total for today (local midnight to now), summed by Health Connect itself, read by the phone app (`syncStepsFromHealth`) and saved as the day's row | When Home opens, and each time the app comes back to the front. Only in the phone app, only with Profile's "Steps from your phone" on. Never in the background. |
| A recorded walk or run (Exercise) | The watch app's own count while it records the same workout; else the phone's own step sensor (live); at End, Health Connect for that window | Live while recording; once at End |

The watch's steps reach Health Connect only one way: **watch → Samsung Health on the phone → Health Connect**. Our app
never talks to the watch for the daily count; it reads Health Connect.

## What did NOT change since it worked (his phone, 23 Nov 2026: "steps work and look correct")

- The read itself (`stepsBetween`, today's window, the Home trigger): unchanged since it was built on 20 Nov.
- The health plugin: the same version (8.13.0).
- The Android permission: READ_STEPS is still declared, and the 46 removals do not touch it (`test:phone-app` §1).
- Nothing in the app clears the "Steps from your phone" switch.

So the step code did not break. The cause is on the phone, and three things fit "it worked, then stopped".

## Likeliest causes, in order

1. **Health Connect took the app's permission away.** Every phone and watch rebuild since 25 Nov reinstalled the app.
   A reinstall from a build signed differently (a cable debug build, then a Play test build, or the other way round)
   needs an uninstall first, and an uninstall removes the Health Connect permission. Until today the app said NOTHING:
   the switch stayed "On" and the ring just stayed empty, because a refused read was silent. (If the app was
   uninstalled, the switch itself also reads Off.)
2. **Samsung Health stopped sending steps to Health Connect.** A Samsung Health update can switch its Health Connect
   sharing off, or it syncs late. The app then reads a total of 0 (or a morning figure that stops moving).
3. **A count that went down was saved.** If Samsung Health stopped sharing mid-day, Health Connect's total for today
   could fall (often to 0), and the app wrote that lower figure over the morning's, still labelled "From Health
   Connect". Fixed today: a day's steps from the phone now only go up.

Not confirmed without his phone: which of 1 or 2 it is. The checklist below tells them apart in two minutes.

## His two-minute checklist (on the phone)

1. Open the app, **Profile → Steps from your phone**. Does it say On? If Off, tap "Use Health Connect" and allow
   Steps; done (cause 1, the reinstall).
2. Same sheet: tap **Check what your watch shares**, make the report, and send it. The steps lines say which it is:
   - "today's total could not be read" → permission (cause 1). Go to step 3.
   - "today's total: came back as nothing", or no step records in the last 24 hours → Samsung Health is not sending
     (cause 2). Go to step 4.
   - Records listed, the last one hours old → Samsung Health is sending late (cause 2).
3. **Phone Settings → search "Health Connect" → App permissions → Personal TrAIner** → turn **Steps** on.
4. **Samsung Health → ☰ (menu) → Settings → Health Connect**: make sure it is connected and Steps is allowed to be
   written. Then in **Health Connect → App permissions → Samsung Health**, Steps should be on.
5. Back in the app, close and reopen it. Home's ring should fill and say "From Health Connect".

## What changed in the app (needs a phone app rebuild)

- A refused read is said: Home shows "Health Connect stopped sharing your steps with the app. Allow them again in
  Profile, Steps from your phone." and Profile shows the same with an **Allow steps again** button. Any other failed
  read says "Couldn't read your steps from Health Connect just now."
- Android's Profile sheet says where to look when steps stay at 0 (Samsung Health, Settings, Health Connect), as the
  iPhone's already did.
- A day's phone count is never lowered by a later, smaller one.
