# The calmer Exercise screen (his approval 24 Dec 2026)

Asked "how can we improve the ux/ui", shown the drawing in `docs/design/exercise-calm-2026-12-24/exercise-calm.png`, and
asked "Shall I build this Exercise screen once the current fixes are live?", he said "Yes". Not built. Build it AFTER the
phone, watch and coach-message branches reach `main`: all three touch these files.

1. **Before a session:** title, one "Week N of 16" button, the menu, the day strip, the session card (minutes, name, Start),
   ONE coach line, then the exercises. The first exercises are in sight without scrolling at 390 x 844. Program, Week view,
   the phase note and the week arrows go behind the one button; swiping the strip still changes the week.
2. **One line, one place:** a due check-in takes the coach line's place; never both.
3. **During a session:** the strip steps aside. The session name, "4 of 18 sets", the time running and a thin bar are the
   top. Only the current exercise is open; done and coming ones are one line each.
4. **One bar at the bottom:** the log button, with the numbers it will save; while resting it IS the rest timer (time, what
   is next, -15, +15, Skip) and turns back when the rest ends. No "Session running" pill beside it, nothing over a set.
   This moves the rest timer from under the set (his 22 Dec report was a finished rest sitting mid-screen: a finished rest
   must leave by itself here).
5. Nothing is removed: every action the screen has today stays reachable, and the plan lists where each one went before
   building. Warm-ups, drop sets, supersets, own workouts, circuits, runs, rest days, the finish and short sessions are
   drawn in the new layout, not left in the old one.

Check at 390 and 360 px, normal and 20 px text, light and dark themes, and show him the real screen before it goes live.

## The focus view (drawn 24 Dec 2026 on his "draw the focus view"; NOT approved yet)

`docs/design/exercise-calm-2026-12-24/focus-view.png`. One exercise full screen, no tab bar: weight and reps with − / +, one
Log button, then a full-size rest, then the effort question while he rests before the next exercise. "List" goes back to
the calmer Exercise screen; ⋯ is the exercise's own menu. Same rows, same save, same rest clock as the list: a second way
to look at one session, never a second copy of it. Open: whether Start session opens it or the list.
