import type { Tab } from '@/lib/app-route'

/**
 * The stops of the post-onboarding app tour, and nothing else. ONE tour (his ruling 22 Nov 2026, "it should be one
 * tour only, not a tour and a full tour"), and every stop SHOWS what it describes: a stop about something behind a tap
 * has the screen open it (tour-stage.ts), and a stop about logging a set has a set to log on any day.
 *
 * Lives here rather than inside AppTour.tsx for the same reason
 * first-run-intro.ts exists: this is pure CONTENT — no DOM, no state, no
 * effects — and pulling it out is what lets a gate read the real strings and
 * the real target keys instead of a copy of them that drifts. AppTour.tsx
 * owns the behaviour; this owns the words and the order.
 *
 * `target` / `nav` are `data-tour` attribute values. NOTHING IN THE COMPILER
 * CHECKS THEM: rename a wrapper in Dashboard.tsx and the tour quietly loses
 * its spotlight, dims the screen and points at nothing. test:app-tour is what
 * makes that a build failure instead of a bug report.
 */

/** One stop. `nav`/`gate` mark the stops the user has to act on; the rest are Next-only. */
export interface TourStep {
  key: string
  tab: Tab
  /** `data-tour` key of the element the brief points at. Null = a centred card over a full dim. */
  target: string | null
  /** `data-tour` key of the thing to TAP first. Its presence is what makes a stop gated. */
  nav?: string
  /** This stop is gated on an action rather than on arriving at a tab. */
  gate?: boolean
  /** Shown in the tap phase, above the pulsing target. */
  teaser?: string
  /** The `→ …` line in the tap phase. */
  tapHint?: string
  /** Shown in the info phase. */
  copy: string
  /**
   * The set stop's words on a day its row has NO weight to offer — a
   * medicine-ball warm-up first, whose box says "type it" and whose blank ✓ is
   * refused. Ashley's ruling, 24 Sep 2026, from three options: change the
   * words (over pointing at a later exercise, and over skipping the stop).
   * Here, not in AppTour.tsx, so the honesty scan reads them too.
   */
  typedWeightTapHint?: string
  typedWeightCopy?: string
  /**
   * Stands in for `copy` while the thing this stop points at genuinely is not
   * there yet. Lives HERE rather than as a literal in AppTour.tsx so it goes
   * through the same honesty scan as every other line — copy written inside
   * the component would escape the check entirely, which is the exact failure
   * the header above exists to prevent.
   */
  pendingCopy?: string
  /**
   * The words on a day with no set left to log, when the Exercise tab has put up the next session to practise on
   * (tour-stage.ts). `{day}` is that session's weekday. Here, so the honesty scan reads it too.
   */
  practiceCopy?: string
  /**
   * Home's words on a day its card has no Start button (a rest day, a session done or moved; device test, 29 Nov 2026,
   * W7: the stop named "Up next" and "the button at the bottom" over a rest day that had neither). Here, so the
   * honesty scan reads it too.
   */
  noStartCopy?: string
  /**
   * The `data-tour` key of the control an opened menu hangs off. The tour scrolls it into view first, so the menu it
   * opens lands on screen (found 22 Nov 2026: the day menu opened 790px above the screen, its button scrolled away).
   */
  opener?: string
  title?: string
  last?: boolean
  /** Shown only in the phone app (the Phone & watch stop: on the website those rows are one "Needs the phone app"). */
  phoneOnly?: boolean
}

/**
 * Copy and order are FINAL — signed off on the prototype, in the coach's
 * voice, and carried over verbatim. Two constraints they encode, so a later
 * edit does not quietly drop them:
 *
 *  - Every stop says what the screen is FOR, not what it contains. "Home
 *    answers one question — what's next" is the shape; a feature list is not.
 *  - Nothing here claims a capability the coach would then decline. The tour
 *    is the app's first promise to a new user, so the honesty rule that
 *    governs first-run-intro.ts governs this too.
 */


export const TOUR_STEPS: TourStep[] = [
  {
    key: 'welcome', tab: 'dashboard', target: null,
    title: 'Quick tour?',
    // "I'll keep your place" was TRUE and is not any more, which is the kind
    // of thing a behaviour change quietly leaves behind. Skip used to park the
    // tour and leave an undismissable "Resume the tour" pill; it now ends it
    // for good, so the promise had to change with it. The replacement names
    // where the tour actually lives afterwards, because a permanent Skip is
    // only fair if you can see the way back before you take it.
    copy: "Your plan's built and ready. Give me three minutes and I'll show you where everything lives, opening things up as we go. Skip anytime; it's in the settings menu whenever you want it.",
  },
  {
    key: 'hero', tab: 'dashboard', target: 'hero',
    // "Home shows; it never logs." stood here from 3 Sep 2026, when Home was a
    // read-out. Three days later water, steps and the weigh-in became things
    // you log ON Home, the very next stop started saying so ("logged right
    // here"), and this sentence was never revisited — so for a month the tour
    // contradicted itself across two consecutive cards (test log L7, 9 Oct
    // 2026). What is still true is narrower: Home never logs a SET. The claim
    // is scoped to that rather than dropped, and test:app-tour §10 now holds
    // any "never logs" line to what that tab's own code does.
    // ONE-PAGE HOME (17 Oct 2026): the session is the first row under Up next, and the start button is
    // docked at the foot of the screen.
    // NO "UP NEXT" (device test, 29 Nov 2026, W7): Home has no such heading; today's session is the card itself, and its
    // Start button opens Exercise. On a day with no button the stop says what the card does show.
    copy: "Home answers one question — what's next. Today's session is this card, and its Start button takes you to Exercise, where every set gets logged. Home shows your training; it never logs a set.",
    noStartCopy: "Home answers one question — what's next. There's no session to start today, so this card says what today is and what's coming; on a training day it holds the session and a Start button that takes you to Exercise. Home shows your training; it never logs a set.",
  },
  {
    key: 'tiles', tab: 'dashboard', target: 'tiles',
    // WHERE EACH NUMBER IS LOGGED, as of 6 Sep 2026 ("Home becomes the day"):
    // water, steps and the weigh-in are logged on Home itself; calories are
    // the one read-out here, owned by Nutrition. (This comment used to
    // describe the 5 Sep arrangement, when steps lived on Exercise — a day
    // out of date for a month. The copy below was right; the note was not.)
    // ONE-PAGE HOME (17 Oct 2026, her ruling "Tap the steps ring"): water left Home for Nutrition's water
    // cell; steps are logged from the Steps row of this key. The weigh-in is lower down, under Progress.
    copy: 'Your day so far, as four rings. Calories, protein and water are read-outs — tap them to go to Nutrition, which owns them. Steps are logged right here: tap Steps.',
  },
  {
    // OPENED FOR THE STOP (22 Nov 2026): Home's Progress opens itself while the tour is here (tour-stage.ts).
    key: 'progress', tab: 'dashboard', target: 'progresspanel',
    copy: 'Progress, opened up: the phase you are in, your personal bests and your weigh-ins. Tap Weight in here to log one and see your weekly averages on a graph.',
  },
  {
    key: 'nutrition', tab: 'nutrition', target: 'rings',
    nav: 'navNutrition', tapHint: 'Tap Nutrition', teaser: 'Next stop — where your food lives.',
    // Steps used to be named here. They moved to Exercise on 5 Sep 2026, so
    // this step is food and drink only — naming them here would point at a
    // row that is no longer on this screen. The water quick-adds went the
    // same way on 6 Sep (to Home, with the rest of the day's logging), so
    // this copy no longer promises a tap it cannot deliver on this tab; what
    // Nutrition owns is the read-out and the targets behind it.
    // THE RINGS CARD (Nutrition Week, his 3d of 11 Nov 2026): one circle of rings with a row for each, and water logged
    // from its "+ Water" pill. Before that (17 Oct) there were no rings here and water was behind a water cell.
    // BATCH 1 (4 Dec 2026): "+ Water" opens the water sheet: any amount, today's list, and the daily target.
    copy: "Everything you eat and drink lives here: what's left today, your macros, and your water — tap + Water to log any amount or change your daily target. The targets behind them are one tap down, in Targets & plan settings.",
  },
  {
    key: 'mealstrip', tab: 'nutrition', target: 'mealstrip',
    copy: "Tap any day ahead to see what you're eating, swap a meal before you get there, or add that day to your shopping list. Week shows all seven at once.",
  },
  {
    key: 'meals', tab: 'nutrition', target: 'meals',
    // BATCH 1 (4 Dec 2026): the round + logs a food or a drink yourself, under the meal you pick.
    copy: 'Your meals for the day. Open one to log it, swap it, or regenerate it. The round + logs anything else you ate or drank — every kcal here feeds the numbers above.',
    // Since 6 Sep 2026 the app hands over before the meals are built, so this
    // stop can be reached while they are still coming. `copy` promises three
    // things you can do to a meal; over an empty slot that is a promise the
    // app cannot keep the moment it is made, which the honesty rule above
    // rules out. Ashley chose to wait here rather than skip the stop or
    // reword it permanently, so this is what the wait says.
    pendingCopy: "Your meals go here — I'm still building them. Give me a moment and they'll appear right below.",
  },
  {
    // The first meal opens itself for this stop (22 Nov 2026), so the sheet it describes is the one on screen.
    key: 'mealsheet', tab: 'nutrition', target: 'mealsheet',
    copy: "Open a meal and you get this: what's in it and how to cook it, the heart for one you love so it comes round more often, Swap when there's another dish to have instead, and Eating out, which fits the rest of the day around a meal out.",
  },
  {
    // THE SHOPPING LIST, OPENED (tidy-up, his "Build as recommended", 4 Dec 2026): the tour named it and never showed it.
    key: 'grocery', tab: 'nutrition', target: 'grocery',
    copy: "Your shopping list, opened: built from the meals ahead, by aisle. Tick things off as you shop, add your own, and pick 3, 7 or 14 days to shop for.",
  },
  {
    key: 'exercise', tab: 'exercise', target: 'extoday',
    nav: 'navExercise', tapHint: 'Tap Exercise', teaser: 'Now the training side.',
    // Steps MOVED here from Nutrition, and this is the one place the tour can
    // say so. Anyone who used the old Nutrition logger will otherwise go
    // looking for it on the tab it left.
    // EXERCISE WEEK (his handoff, 12 Nov 2026): no rings; the strip of days, "Week" for every day on one screen, and
    // "Program" for the whole plan and its phases.
    // CHANGED 4 Dec 2026 (tidy-up): the strip is today and the next six days since his 15 Nov ruling, not "this week".
    copy: 'Your program lives here — today and the next six days across the top (the arrows go back and forward), my notes on the week (tap to read the whole thing), and today’s session right below. Tap Week to see every day’s session on one screen, and Program for the whole plan and the phase you’re in.',
    // A DAY WITH NOTHING TO LOG (his request 22 Nov 2026: "Even if it's trying to show how to log a set on a day that
    // there is no sets to log it should still show the user").
    practiceCopy: "Your program lives here. There's nothing left to log today, so I've put up {day}'s session to practise on: nothing you do here counts, and it goes when we leave. Tap Week to see every day's session on one screen, and Program for the whole plan.",
  },
  {
    key: 'set', tab: 'exercise', target: 'setrow', gate: true,
    tapHint: 'Tap the ✓ to log the set', teaser: 'Your turn — log a set.',
    // PRACTICE (his ruling 17 Nov 2026): the set comes back off when the tour moves on, and the copy says so.
    copy: "Logged — that easy. Leave the fields blank and I'll take the prescribed numbers; your rest timer starts on its own. This one was practice, so I'll take it off when we move on.",
    // "Leave the fields blank" is false on a row that just made them type, so
    // the claim is narrowed to where it holds rather than dropped.
    typedWeightTapHint: "Type the weight you're using, then tap the ✓",
    typedWeightCopy: "Logged — that easy. Wherever I've given you a weight, leave the fields blank and I'll take the prescribed numbers; your rest timer starts on its own. This one was practice, so I'll take it off when we move on.",
  },
  {
    // Shown under the main lift for this stop (22 Nov 2026): in a session it comes once a lift's sets are all logged.
    key: 'effort', tab: 'exercise', target: 'effort',
    copy: "When a lift's sets are done I'll ask this: too easy, about right, or too hard? One tap, and your answer moves the next session's weight.",
  },
  {
    key: 'exmenu', tab: 'exercise', target: 'exmenu-open', opener: 'exmenu-anchor',
    copy: "Every exercise has this menu: About this exercise, swap it, move it earlier or later, take it out of today, or ban it for good. Every change shows an Undo.",
  },
  {
    // THE ABOUT SHEET, every tab (his request 22 Nov 2026: "show the about exercise tab, and everything in it").
    key: 'about-howto', tab: 'exercise', target: 'about',
    copy: "About this exercise, first tab: How to. A YouTube search for a video of the form, why it's in your plan, and how to do it, step by step.",
  },
  {
    key: 'about-muscles', tab: 'exercise', target: 'about',
    copy: 'Muscles: the ones it works, lit up on the body map, front and back, with their names underneath.',
  },
  {
    key: 'about-history', tab: 'exercise', target: 'about',
    copy: "History: how it's going over time, your personal bests, and every session you've done it. It fills up as you train.",
  },
  {
    key: 'daymenu', tab: 'exercise', target: 'daymenu-open', opener: 'daymenu',
    copy: "This menu is for the whole day: What happened? for when the day doesn't go to plan, and Session history for every workout you've logged.",
  },
  {
    key: 'whathappened', tab: 'exercise', target: 'whathappened',
    copy: "What happened?, opened. What it offers depends on the day: move the session, make it a rest day, log something you did instead, say you did it without the app or missed it, or ask for a shorter or easier session when time or energy is short.",
  },
  {
    // YOUR OWN WORKOUT AND CARDIO, OPENED (tidy-up, 4 Dec 2026): Start a workout was on no stop.
    key: 'startworkout', tab: 'exercise', target: 'ownchooser',
    copy: "Training off the plan? Start a workout of your own, on any day, or pick a cardio session and press Start: I time it, the phone app picks up your steps and heart rate when it can, and it lands in your log.",
  },
  {
    // CORRECTED 13 Sep 2026, TWICE OVER.
    //
    // The copy named the grocery list, and grocery LEFT this tab on 12 Sep —
    // it has its own screen and a card on Home now. So the tour had been
    // pointing at a tab and describing something that is not on it, which is
    // the exact class of claim `chat-app-reality` polices for the coach and
    // nothing was policing for the tour.
    //
    // The target moved from the whole tab to the timer section, because 4a
    // made the tab taller than a phone screen and the spotlight hole fell off
    // the bottom of it. Under 4b (14 Sep 2026) it points at the Timers ROW,
    // because the card it used to point at is no longer on the tab at rest.
    //
    // AND THE COPY MOVED WITH IT. It said the protocols were "right here",
    // which stopped being true the moment they went behind this row. The tour
    // has no gate holding it to what the app contains — CLAUDE.md names that
    // as unguarded and already wrong once, over this same grocery/Tools move —
    // so it is corrected by hand and by reading the screen, not by a check.
    key: 'tools', tab: 'tools', target: 'toolstimer',
    nav: 'navTools', tapHint: 'Tap Tools', teaser: 'Two doors left.',
    // AND BACK AGAIN, 1 Nov 2026: Tools 2a (31 Oct) put the three timers on the page as tiles, so "behind here"
    // stopped being true. Said as it is now.
    copy: 'All four timers are right here — a round timer with every protocol (Tabata, EMOM, or your own), a countdown timer you set, a stopwatch, and a lap timer. Start one and it keeps going while you use the rest of the app.',
  },
  {
    key: 'plates', tab: 'tools', target: 'plates',
    // MADE TRUE 4 Dec 2026 (tidy-up): it said "works for adjustable dumbbells" with no way to say so; the bar weight is the way.
    copy: "The plate calculator: set the weight and I'll show you what goes on each side of the bar. For adjustable dumbbells, set the bar to your handle's weight.",
  },
  {
    // THE TOOLS ROWS (tidy-up, 4 Dec 2026): the program, history and shopping list rows were on no stop.
    key: 'toolsrows', tab: 'tools', target: 'toolsrows',
    copy: 'Below the timers: your whole program, week by week, every session you have logged, and your shopping list. One tap each.',
  },
  {
    key: 'settings', tab: 'tools', target: 'settings-open', opener: 'settings',
    // Names the two things the gear gained, and closes the loop the welcome
    // step opens: it now promises the tour is "in the settings menu", so the
    // step that shows the settings menu has to point at it.
    copy: 'The gear, opened: Profile, which is everything I know about you, and this tour if you ever want it again.',
  },
  {
    // Profile opens itself for this stop (22 Nov 2026), over Tools; it closes again when the tour moves on.
    key: 'profile', tab: 'tools', target: 'profile',
    // ONLY THE TOP IS IN SIGHT under the card (verify:tour-real holds the rows named first), so the rest is said as further down.
    // CHANGED 4 Dec 2026 (tidy-up): Profile's groups were renamed and regrouped.
    copy: 'Profile: every answer you gave me, and all of it can be changed. Your body, goal and injuries; your days, kit and a pause for a holiday; your food and allergies; what I remember about you; and how the app looks.',
  },
  {
    // REMINDERS, OPENED (tidy-up, 4 Dec 2026).
    key: 'reminders', tab: 'tools', target: 'profile',
    // True whether or not reminders are live on this phone yet (the sheet then says "Not live yet").
    copy: 'Reminders, opened: this is where you choose which messages I send you first, and how often.',
  },
  {
    // PHONE & WATCH, OPENED (tidy-up, 4 Dec 2026): in the phone app only; it opens the Watch app sheet, how to put it on.
    key: 'phonewatch', tab: 'tools', target: 'profile', phoneOnly: true,
    copy: 'Phone & watch: steps counted for you, heart rate from your watch or a strap, and the watch app. This is how to put it on your watch.',
  },
  {
    key: 'chat', tab: 'chat', target: null, last: true,
    nav: 'chatfab', tapHint: 'Tap the chat button', teaser: 'Last stop — the important one.',
    copy: "And this is where we talk. Anything you'd tell a trainer — a heavy day, a food you hate, a sore shoulder — just say it. Try \"swap my squats\", \"I'm eating out tonight\", or a photo of a menu. Swipe a message to the right to reply to it, and tap the little flag if a reply of mine looks wrong.",
  },
]


export const SET_STEP_KEY = 'set'
/** The stop that can outrun its own content — see its pendingCopy above. */
export const MEALS_STEP_KEY = 'meals'

/** The tour for this device: the Phone & watch stop only in the phone app (tidy-up, 4 Dec 2026). */
export function tourStepsFor(phoneApp: boolean): TourStep[] {
  return TOUR_STEPS.filter(s => !s.phoneOnly || phoneApp)
}
