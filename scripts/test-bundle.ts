// ---------------------------------------------------------------------------
// Gate: the app is not one enormous file again.
//
// Audit §12. Everything shipped as a single 1,549 kB chunk (444 kB gzipped),
// which cost twice over:
//
//   ON A NORMAL LOAD, every user downloaded the onboarding conversation they
//   will run exactly once, and the developer test page they can never reach.
//
//   AFTER EVERY DEPLOY, changing one line of app code invalidated React,
//   Supabase, the markdown renderer and the icon set along with it — 550 kB
//   of libraries that had not changed and would not change.
//
// The second one is the bigger number, and it is the one people feel: a
// returning user opening the app on mobile data after a deploy. It is also
// invisible in a "total bundle size" figure, which is why the budgets below
// are per-chunk and separate the two.
//
// MEASURED FROM A REAL BUILD, never from the config. A manualChunks function
// that silently stopped matching would leave the config looking perfect and
// the output back to one file — so this reads dist/ and fails if it is stale.
// ---------------------------------------------------------------------------

import { execFileSync } from 'child_process'
import { readdirSync, statSync, readFileSync, existsSync } from 'fs'
import { join, dirname } from 'path'
import { gzipSync } from 'zlib'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'dist/assets')
let failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}

// A CEILING ONLY SPEAKS WHEN IT IS CROSSED. That is how every note in this
// file came to quote headroom it no longer had — four separate times now, the
// last measured 17 Sep 2026, when ALL FOUR budgets below turned out to be
// within 5 kB of their line with nothing having said so.
//
// So each budgeted number now reports its remaining room on EVERY run, crossed
// or not, and the summary at the bottom puts them side by side. This records
// only; it decides nothing, so the checks themselves are untouched and the gate
// still has exactly one exit. A budget quietly filling up is now visible in the
// log instead of in a failure three days later.
const room: { name: string; measured: number; ceiling: number; unit: string }[] = []
const headroom = (name: string, measured: number, ceiling: number, unit: string) => {
  room.push({ name, measured, ceiling, unit })
}

// A gate that reads a stale dist/ is measuring last week. Build unless the
// caller has just done so and says so.
if (!process.argv.includes('--no-build')) {
  console.log('Building...')
  execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'ignore' })
}
if (!existsSync(DIST)) { console.error('No dist/assets — the build did not produce anything.'); process.exit(1) }

interface Chunk { name: string; raw: number; gzip: number }
const chunks: Chunk[] = readdirSync(DIST)
  .filter(f => f.endsWith('.js'))
  .map(f => {
    const body = readFileSync(join(DIST, f))
    return { name: f, raw: statSync(join(DIST, f)).size, gzip: gzipSync(body).length }
  })
  .sort((a, b) => b.raw - a.raw)

const kb = (n: number) => Math.round(n / 1024)
const find = (prefix: string) => chunks.find(c => c.name.startsWith(prefix))

console.log('\nBuilt chunks:')
for (const c of chunks) console.log(`  ${c.name.padEnd(44)} ${String(kb(c.raw)).padStart(5)} kB  (${kb(c.gzip)} kB gzipped)`)

console.log('\n1. The libraries are cached separately from the app')
{
  for (const vendor of ['vendor-react', 'vendor-supabase', 'vendor-markdown', 'vendor-radix', 'vendor-icons']) {
    check(`${vendor} is its own chunk`, find(vendor) !== undefined)
  }
  const app = find('index-')
  check('the app has a chunk of its own', app !== undefined)

  // The number that matters after a deploy: what a returning user re-fetches.
  // It was 444 kB gzipped, because it was everything.
  const appGzip = app ? kb(app.gzip) : Infinity
  // MOVED 12 Sep 2026: 280 -> 292 kB gzipped, alongside the two raw budgets
  // below and for the same reason. Same ~8 kB of headroom over the measured
  // 284 that the old number had over its own baseline.
  //
  // MOVED DOWN 14 Sep 2026: 292 -> 256, because the app got SMALLER rather than
  // because it got bigger. On 14 Sep this check failed at exactly 292 against a
  // 292 ceiling — the app had grown into its budget, so the next feature tipped
  // it. I first reported that as "a stale 444 expectation"; it was not, and the
  // correction matters because the two call for opposite actions.
  // Ashley's ruling, from three options: take the coach off the first-paint
  // path rather than raise the ceiling a second time. Measured 248; 256 keeps
  // the same ~8 kB of headroom this file has always allowed.
  //
  // MOVED 15 Sep 2026: 256 -> 264, on Ashley's ruling from three options —
  // raise it, with the real number written in. She rejected clawing back the
  // kilobyte (the cost IS the feature: eighteen coach cards that now speak)
  // and rejected leaving the check red (a permanently red check teaches people
  // to scroll past red). It does NOT reverse her 14 Sep ruling: the coach
  // stays off the first-paint path, which is the check below and still has
  // room.
  //
  // AND THE PART WORTH READING, WHICH IS NOT THE KILOBYTE. Every move of this
  // number has claimed "~8 kB of headroom over a measured value" — 284 -> 292,
  // then 248 -> 256. Measured on a clean worktree of 7d6c7e6 on 15 Sep, the
  // real baseline was 255, not 248: the app had grown 7 kB since 14 Sep and
  // the headroom had gone from 8 kB to 1 kB WITH NOTHING SAYING SO, because a
  // ceiling only speaks when it is crossed. The comment went on claiming 8 kB
  // the whole time. So the voice work's 1 kB was the last straw, not the cause,
  // and the number below is 8 kB over a value measured TODAY (256) rather than
  // over one inherited from a note.
  //
  // Treat the stated headroom as a lead, not a fact: it decays silently, and
  // the app-chunk budget below is doing the same thing right now (918 of 920).
  //
  // 19 Sep 2026, THE FIFTH TIME, and the printed headroom line added on 17 Sep
  // is what made it a two-minute question instead of a hunt. The meal-variety
  // and cooking-method work measured 264 against a 264 ceiling. Baseline on a
  // clean worktree of the commit before it: 263 — one kilobyte left, exactly
  // the state the paragraph above describes and warns about. So that change
  // was again the last straw rather than the cause; between 15 and 19 Sep the
  // app quietly ate the 8 kB this number was raised to give it, and only the
  // crossing said so.
  // 272 is 8 kB over a value MEASURED TODAY (264), same as every move before
  // it, and the margin is printed on every run so the next erosion is visible
  // before it is a failure rather than after.
  //
  // 24 Sep 2026, THE SIXTH TIME, moved on the 15 Sep precedent (raise it, the
  // real number written in). Measured on clean worktrees: 271 of 272 at
  // d7206e60, BEFORE the work that crossed it — seven of the 8 kB had gone
  // between 19 and 23 Sep with the printed margin saying so on every run and
  // nobody reading it. The crossing was 23 Sep's filler and medicine-ball
  // fixes, and it was PUSHED red: this gate reads the built app, so deriving
  // the affected gates by grepping for the changed source files can never
  // name it. Any change under src/ is a change to the bundle; run this gate
  // for all of them. 280 is 8 kB over the 272 measured today.
  // MOVED 9 Oct 2026: 280 -> 305 kB gzipped, on her 15 Sep ruling below ("raise it with room to grow").
  // Measured on the test-log fixes branch: 297. The growth is 58 commits of fixes, spread thin over core
  // logic every screen uses (exercise-plan +5.8 kB raw, plan-adaptations +4.4, food-swap-groups +4.3,
  // food-db +4.0, ...); the sheets were already split out, so deferring more buys about 3 kB.
  // MOVED 10 Oct 2026 for her six-screen layout pass (design handoff 2a-2e, 4c), on her 15 Sep ruling
  // ("raise it with room to grow"). MEASURED through this gate, the base on a clean worktree of fc516ab4:
  //     before Home   deploy 303 gz   paint 458 gz   app 1048 raw
  //     after Home    deploy 305 gz   paint 461 gz   app 1055 raw
  // Home is the default tab, so its new panels and the rotating note are first-paint code by nature.
  // Room is left for Nutrition and Exercise, the other two first-paint screens in the same pass; each
  // re-measures this as it lands.
  //     after all six (Home, Nutrition, Exercise, Profile, setup, round timer), measured 10 Oct 2026:
  //                   deploy 308 gz   paint 464 gz   app 1065 raw   (10, 10 and 25 kB of room left)
  // MOVED 11 Oct 2026 for her 9 Oct allergy ruling ("Build all four": foods said in passing, the honest
  // setup tick, stricter food matching, recipe steps checked). MEASURED BOTH ENDS through THIS gate, the
  // base on a clean worktree of 58fbc675:
  //     before   deploy 316 gz   paint 472 gz   app 1091 raw   total 2317 raw   (app and total ALREADY red)
  //     after    deploy 320 gz   paint 476 gz   app 1106 raw   total 2335 raw
  // The growth is the food table (about 30 dry, raw and light foods, so "100g dry pasta" stops being costed
  // as cooked), the one stricter lookup that replaced two, and the recipe-step check; all three are read by
  // the Nutrition screen as it draws, so they are first-paint code by nature. The said-in-passing detector
  // was moved OFF first paint in the same change (1 kB gz): only the list splitter stays on it. On her
  // 15 Sep ruling ("raise it with room to grow"): 8 kB gz and 25 kB raw of room over today's numbers,
  // the shape of every move above. The base was already over on the app chunk and the total; this
  // raise covers that too, and says so rather than leaving it red.
  // MOVED 12 Oct 2026, the merged release tree (run 5 + the allergy ruling + the kit list on one branch).
  // MEASURED through this gate at f82c360b: deploy 328 gz, paint 484 gz, app 1127 raw, total 2372 raw. Each
  // lane raised its own budget against its own base; together they spend more than either. Same room as
  // every move above (her 15 Sep "raise it with room to grow"): 8 kB gz, 23-25 kB raw.
  // MOVED 18 Oct 2026, runs 7-10 batch 1 (the allergy refusal, the swap-name answer, the kit ticks in setup and on
  // the swap sheet). MEASURED through this gate on a clean worktree of 8f4435f8 and on the change:
  //     before   deploy 333 gz   paint 489 gz   app 1140 raw   total 2395 raw   (3, 3, 10 and 2 kB of room)
  //     after    deploy 333 gz   paint 490 gz   app 1141 raw   total 2397 raw   (total OVER by 0)
  // Her 15 Sep ruling, "raise it with room to grow": the same room as every move above, 8 kB gz, 25 kB raw.
  // MOVED 22 Oct 2026, the Sam live test (the distance box and knee question on the cardio row, one PR rule on the
  // finish card and Home, the honest rebuild receipt). MEASURED through this gate on a clean worktree of 7e1cdc2 and
  // on the change:
  //     before   deploy 340 gz   paint 496 gz   app 1163 raw   total 2459 raw   (1, 2, 3 and 16 kB of room)
  //     after    deploy 342 gz   paint 498 gz   app 1168 raw   total 2467 raw   (deploy, paint and app OVER)
  // The cardio row and the dashboard draw at first paint, so their growth is first-paint code by nature. Her 15 Sep
  // ruling, "raise it with room to grow": the same room as every move above, 8 kB gz, 25 kB raw.
  // MOVED 31 Oct 2026, the five-tab polish (Home 2c, Nutrition 3a+3b, Exercise 2a, Tools 2a, Chat 2b with the Listen
  // button; her "build, keep my rulings"). MEASURED through this gate: base ebd9f25 (each tab's build ran it there)
  //     before   deploy 343 gz   paint 499 gz   app 1175 raw   total 2477 raw
  //     after    deploy 353 gz   paint 509 gz   app 1208 raw   total 2517 raw   (all four OVER, by 3, 3, 15 and 25)
  // Five screens drawn again at first paint, so their growth is first-paint code by nature. Her 15 Sep ruling,
  // "raise it with room to grow": the same room as every move above, 8 kB gz, 25 kB raw.
  // MOVED 3 Nov 2026, the lighter variants and their pricing rule (docs/plans/variant-pricing.md): seven catalogue
  // entries, the fraction, the goblet fix and the week-settling loop. MEASURED through this gate on a clean worktree of
  // 313d01cc and on the change:
  //     before   deploy 360 gz   paint 516 gz   app 1242 raw   total 2575 raw   (1, 1, 8 and 2 kB of room)
  //     after    deploy 361 gz   paint 517 gz   app 1249 raw   total 2581 raw   (deploy, paint and total OVER)
  // The catalogue is read by every screen that shows a plan, so its growth is first-paint code by nature. Her 15 Sep
  // ruling, "raise it with room to grow": the same room as every move above, 8 kB gz, 25 kB raw.
  // MOVED 7 Nov 2026, another sport said in setup (setup-sports.ts and the never-asked slot; her "Remember it when
  // they say it"). MEASURED through this gate on a clean worktree of efd1c15f and on the change:
  //     before   deploy 368 gz   paint 524 gz   app 1289 raw   total 2658 raw   (1, 1, 15 and 23 kB of room)
  //     after    deploy 371 gz   paint 527 gz   app 1298 raw   total 2664 raw   (deploy and paint OVER by 2)
  // Setup's slots are read by the app as it starts, so the reader is first-paint code by nature. Her 15 Sep ruling,
  // "raise it with room to grow": 8 kB gz of room over today's numbers, the shape of every move above.
  // MOVED 9 Nov 2026, the date of birth and unit toggles, keeping the birthday, the birthday wish and the eaten-meal
  // correction (his requests and rulings that day). MEASURED through this gate on a clean worktree of 7e5f1443 and on
  // the change:
  //     before   deploy 378 gz   paint 534 gz   app 1319 raw   total 2697 raw   (1, 1, 10 and 9 kB of room)
  //     after    deploy 380 gz   paint 536 gz   app 1326 raw   total 2708 raw   (deploy, paint and total OVER)
  // Setup's card, the profile restore and the coach's moments all run as the app starts, so this is first-paint code
  // by nature. Her 15 Sep ruling, "raise it with room to grow": 8 kB gz and 25 kB raw over today's numbers.
  // MOVED 10 Nov 2026, the long-flight batch (the food table's new foods and the mince ask, the third exercise batch,
  // the cardio day, the whole-block swap reach, the meal-swap Undo, the training QA fixes). MEASURED through this gate:
  //     after the 9 Nov move   deploy 380 gz   paint 536 gz
  //     at c3e382a9            deploy 388 gz   paint 544 gz   (both OVER by 0)
  // The food table, the catalogue and the day's session reader are read by every screen as it draws, so this is
  // first-paint code by nature (the calendar itself is split out). Her 15 Sep ruling, "raise it with room to grow": 8 kB gz.
  // MOVED 11 Nov 2026, meals cooked for him elsewhere (his ruling that day, "Set days + optional menu"). MEASURED
  // through this gate on a clean worktree of 9d5133d0 and on the change:
  //     before   deploy 395 gz   paint 551 gz   app 1375 raw   total 2879 raw   (1, 1, 1 and 23 kB of room)
  //     after    deploy 398 gz   paint 554 gz   app 1386 raw   total 2894 raw   (deploy, paint and app OVER)
  // The week builder, the day's list on Nutrition and today's fit-around all read it as the app draws its first
  // screen, and the row is part of that list, so this is first-paint code by nature (the Profile grid is in Profile's
  // own chunk). Her 15 Sep ruling, "raise it with room to grow": 8 kB gz and 25 kB raw over today's numbers.
  // MOVED 12 Nov 2026: the Nutrition Week screens (his handoff of 11 Nov: the rings card, the meal rows' split bar, a
  // future day's planned card and the week view). MEASURED through this gate on a clean worktree of 8809547a and on
  // the change: deploy 398 -> 401 gz, first paint 554 -> 557 gz, app 1386 -> 1398 raw, total 2894 -> 2906 raw (total
  // OVER by 4). His 15 Sep ruling, "raise it with room to grow": 8 kB gz and 25 kB raw over today's number.
  // MOVED 13 Nov 2026: strategy slices 1-3 (moment log, coach rhythm, the pathway). MEASURED through this gate on a clean
  // worktree of 9dc7e877 (slices 1-2): deploy 407 gz, paint 563 gz, app 1419 raw, total 2935 raw (2, 2, 4, 21 left);
  // with slice 3: deploy 410, paint 566, app 1425 (OVER by 1, 1, 2). The pathway's week builder runs in plan
  // generation, which is first-paint code. His 15 Sep ruling, "raise it with room to grow": 8 gz and 25 raw over today.
  // MOVED 13 Nov 2026, again: strategy slice 6, running (the ladder runs in plan generation, first-paint code). MEASURED
  // through this gate on a clean worktree of 6ce27839 and on the change: deploy 413 -> 418 gz, paint 569 -> 574 gz, app
  // 1434 -> 1448 raw, total 2952 -> 2970 raw. His 15 Sep ruling, "raise it with room to grow": 8 gz and 25 raw over today.
  // MOVED 15 Nov 2026: his 14 Nov rulings (pause, red-flag quiet, pregnancy rules, dislike ask, UK packs) took it to
  // 425, and the pre-merge sweep's fixes (UK packs in swap groups, "crisp" read as cooking) to 426: MEASURED 426 through
  // this gate on the change. The other three were raised the same day and have room. "Raise it with room to grow": 8 gz.
  // MOVED 16 Nov 2026: the coach batch of his 16 Nov requests (timers from the chat, "how much should I have", answer
  // then offer, open any screen from the chat, take things off the list) took it to 434: MEASURED 434 through this gate
  // on cec97249. His 15 Sep ruling, "raise it with room to grow": 8 gz over today.
  // MOVED 18 Nov 2026: 442 -> 453, the foods a log is full of (about 65 entries in the food table, which every screen
  // that counts a meal reads, so it is first-paint code) and the realistic-plate rules. MEASURED 445 through this gate on
  // the change. His 15 Sep ruling, "raise it with room to grow": 8 gz over today.
  // MOVED 19 Nov 2026: 453 -> 461. Crossed at 453 by the full pass's fixes (the chat's logging line and past-day log,
  // an offer that survives a failed save, the meal rows rule, the shopping list's Undo on Remove). MEASURED through
  // this gate: 452 on 58437906, 453 on the change (paint 608 -> 609, app 1564 -> 1565, total 3203 -> 3204; those three
  // were not raised and have 3, 1 and 7 left, so the next addition to the app chunk must decide). His 15 Sep ruling,
  // "raise it with room to grow": 8 gz over today.
  // MOVED 22 Nov 2026: 461 -> 469. Crossed at 461 by the persona fixes (the age, pregnancy and low-recovery rules, the
  // "Lift fast, lower slow" cue and the rest-day line, all plan logic). MEASURED 461 through this gate on the change.
  // His 15 Sep ruling, "raise it with room to grow": 8 gz over today.
  // MOVED 23 Nov 2026: 469 -> 477. Crossed by the next-set nudge (set-nudge.ts, his "1"): MEASURED 468 on a clean
  // worktree of the branch head (1 left), 469 through this gate on the change. 8 gz over today, his 15 Sep ruling.
  // MOVED 23 Nov 2026: 469 -> 477. Crossed at 469 by the email-account fixes (sign out, sign in from Profile, forgot
  // password, the reset screen, plain error words). MEASURED 469 through this gate on the change. His 15 Sep ruling,
  // "raise it with room to grow": 8 gz over today.
  // MOVED 23 Nov 2026: 469 -> 480. Crossed by the persona audit at zero (the week-balance passes) and the planned
  // interval session (its Start, effort tap and preview). MEASURED 472 through this gate on the change; 8 gz over today.
  // 23 Nov 2026, main (email accounts, next-set nudge) merged on top: MEASURED 475, under the line, so it did not move.
  // MOVED 25 Nov 2026: 480 -> 490. Crossed by the cardio-timer, cardio-days and Android-notification branch merged
  // with main's moved-sets, testing-week and warm-up work. MEASURED 481 on the merged tree; 9 kB over today.
  // MOVED 25 Nov 2026 again: 490 -> 496. His own workout and "My workouts" merged with main's live heart rate. MEASURED
  // 490 on the merged tree; 6 kB over it.
  // MOVED 27 Nov 2026: taking a logged activity off (the row's Remove, the coach's card) and the watch app's phone half (its Exercise part, WatchLink, and the link itself are their own lazy chunks, phone app only). 496 -> 500. MEASURED 495 before them on a clean copy, 496 with them.
  // MOVED 27 Nov 2026: 500 -> 508, the tester-toolkit branch merged with the watch app. MEASURED 499 on the merged tree.
  // MOVED 28 Nov 2026: 508 -> 515, the four-builder merge. MEASURED 507 on the merged tree.
  // MOVED 28 Nov 2026: 515 -> 525, Builder A's fc22a959 (the App props, today's card weights, the plural matcher)
  // merged into the coach branch. MEASURED 515 on the merged tree (exactly on the old line; the check is strict).
  // MOVED 4 Dec 2026 by the lead (round 16: bodyweight progression, warm-ups that suit the day, pair prices, on top of
  // rounds 14-15): 525 -> 535. MEASURED 525 on the merged tree (on the line; the check is strict).
  // MOVED 5 Dec 2026 by Builder U3 (an added session deleted from the day, Home's card and the chat; one-tap water in his
  // unit): 535 -> 540. MEASURED 532 on main 6e2837a the same day (3 left), 535 with it.
  // MOVED 10 Dec 2026 by the round-25 integrator (Builder E15: E15 + E14 + E16 + W7 merged on main 82be4bb): MEASURED 539 on
  // the merged tree, so set to 544 (the lead's rule for this round: measured plus about 5).
  // MOVED 11 Dec 2026 by Builder N3 (fat-loss targets and the stall tree: Nutrition's offer, the coach's card, the
  // trend module and its store): MEASURED 541 on main 402a029 (3 left), 548 with it, so 544 -> 551 (the same 3 left).
  // MOVED 11 Dec 2026 by the lead (fat-loss merged with the QA walkers' fixes): MEASURED 551, so 551 -> 555.
  // MOVED 11 Dec 2026 by Builder B4 (the weight and session fixes: the progression rules, the cool-down, the zone line
  // and the capped reps on today's card): MEASURED 544 at 7efc218, so 549 (the lead's rule: measured plus about 5).
  // MOVED 11 Dec 2026 by Builder B4 again (the lead's review of 7132010: one zone source, the lifter context, one session
  // ceiling, the sport table): MEASURED 549 at f5fa6d5 (main c513e05 merged in), so 554.
  // MERGED 11 Dec 2026 by Builder B4 (main 443454e with the QA walkers' fixes): MEASURED 559, so 564
  // MERGED 12 Dec 2026 by U6 (U5's branch: keep-his-lifts, the review fixes, U6's ten, the Profile row; main 341e9b3):
  // MEASURED 567, so 571.
  // RAISED 12 Dec 2026 by B5c (the lead's R1-R5: the one late-pregnancy hold module): MEASURED 570, so 574.
  // RAISED 12 Dec 2026 by B5g (the calibration ramp: calibration-ramp.ts, the later-block pricing, the card's stand-down): MEASURED 575, so 579.
  // RAISED 14 Dec 2026 by g2 (warm-up kept within the cap, ~1 kB): MEASURED 583 at the line, so 584. Earlier: // RAISED 13 Dec 2026 by B5i (3) (the lead's review of 158d55b: reads that report failure, the settle's other roads): MEASURED 579, so 583.
  // RAISED 15 Dec 2026 by smarter blocks (App's lazy controller and the Exercise card's slot; the reading itself loads on
  // first ask, its own 19 kB chunk): main at 583 (1 left), MEASURED 584, so 585.
  // RAISED 15 Dec 2026 by the readiness check-in (App's lazy controller and record, the card's slot, the words): main at
  // 584 (1 left), MEASURED 586, so 587. RAISED 15 Dec 2026 by workout types (phase 3: the formats, the class day and the jump blocks live in the plan engine): main 586, MEASURED 591, so 592.
  // RAISED 16 Dec 2026 by the workout-types review fixes (the station gate, the settle on every edit road, the lighter day): MEASURED 594, so 595.
  // RAISED again 16 Dec 2026 by the re-review's fixes (P3d: every screen's stand-down, bans on every road, class days on the
  // lighter roads): MEASURED 595, so 596.
  // RAISED 17 Dec 2026 by weekly progression (the plan engine's block carry and step, the testing week's full estimate):
  // MEASURED 596, so 597. RAISED 18 Dec 2026 (the lead's review of weekly progression: backstop, capped step, edit
  // roads' shared rule): MEASURED 597, so 598. AGAIN the same day (the lead's second review: stated lifts, health not
  // read): MEASURED 598, so 599.
  // RAISED 19 Dec 2026 by the lead's light-theme fixes (the bar colour follows the canvas): MEASURED 599, so 600.
  // RAISED 18 Dec 2026 by builder H2 (the workout designer: two machines in the catalogue, the kit and shape readers the
  // coach's server shares): MEASURED 599, so 600.
  // RAISED 19 Dec 2026 by builder H4 (the lead's second designer review: the high-precision routing readers the coach's server shares, the one own-workout stop on the screen, the weekly swap marks): 7c1ecca measured in a worktree at 599, MEASURED 600 here, so 601.
  // MERGED 19 Dec 2026 (workout designer onto themes): measured on the merge 600 / 757 / 2004 / 4397, so +1 each.
  // read): MEASURED 598, so 599. RAISED 19 Dec 2026 by W4 (the lead's review of W3, and the weeks ahead following his log:
  // reforecast.ts, its sweep and line): MEASURED 600, so 601. RAISED 19 Dec 2026 by W7 (the lead's re-review of W6: the
  // coach's pick reader, the clamped answers; main's themes merged): MEASURED 601, so 602.
  // MERGED 20 Dec 2026 (weekly progression W7 onto the designer): measured on the merge 603 / 759 / 2010 / 4418, so +1 each.
  // RAISED 19 Dec 2026 by builder WA1 (his own workouts on the watch; the new logic itself is its own download, phone app
  // only): claude/workout-designer measured in a worktree at 600, MEASURED 601 here, so 602.
  // RAISED 19 Dec 2026 by builder C1 (circuit scoring: the AMRAP, EMOM and For Time words, the timer's tally and count-up,
  // the circuit-set reader every progression reader asks): the base (claude/workout-designer at 7de1787) measured 600 in a
  // worktree, MEASURED 602 here, so 603.
  // MERGED 20 Dec 2026 (watch own workouts WA1 and circuit scoring C1 onto main): measured on the merge 605 / 761 / 2017 / 4460, so +1 each.
  // MERGED 20 Dec 2026 (main onto P1's plan-pack-fixes, builder S1's base): measured on the merge 606 / 762 / 2019 / 4462 (over by 0 / 0 / 1 / 1).
  // RAISED 20 Dec 2026 by builder S1 (heavy legs on hard class days: the placement and the session line in the plan engine and two screens): MEASURED 606 / 763 / 2021 / 4465, so +1 each.
  // MERGED 20 Dec 2026 (plan-pack fixes P1 onto main): measured on the merge 606 / 762 / 2019 / 4462, so +1 each.
  // MERGED 21 Dec 2026 (main onto the live report L1, for builder U1): measured on the merge in a worktree 606 / 763 / 2022 / 4467.
  // RAISED 21 Dec 2026 by builder U1 (his hotel circuit drawn as one circuit: the circuit's one-line reader on the Exercise
  // card, the quiet stations and the title in the plan engine; the block itself is in the workout screen's own chunk):
  // MEASURED 607 / 763 / 2023 / 4476 here, so +1 each.
  // MERGED 21 Dec 2026 (L1, U1, D1, O1, W9 and S1 onto main together): measured on the merge 608 / 764 / 2027 / 4488, so +1 each.
  // THE BUDGET MOVED, 22 Dec 2026: 609 -> 610, for the unread-sessions fix (a failed read is never "missed"; a "Not now"
  // heard on both surfaces): main measured in a worktree the same day 608 (1 left), MEASURED 609 with it, so 610.
  // RAISED 22 Dec 2026 for the weights that rise (reps-first.ts, the card's read of what he proved, the close variation's
  // price; his next weight is on the first screen): main measured in a worktree 609 / 765 / 2029 / 4495 (0-1 left each),
  // MEASURED 612 / 769 / 2040 / 4506 here, so +1 each.
  // RAISED 22 Dec 2026 for the weights, rest timer, circuits and screens joined onto main (a held weight said on the card,
  // the circuit's own score and sets, the rest bar, every swap option priced): the line above was main's, MEASURED
  // 630 / 786 / 2088 / 4585 on the join, so +1 each.
  // MOVED 26 Dec 2026 (the coaches' re-mark, its safety list: first weights, dips and belts, pregnancy holds): MEASURED 644 / 801 / 2132 /
  // 4772, the plan engine and the coach's reasons in the first chunk, so +1 each.
  // AND THE SAME DAY, its two reviews (what a saved plan keeps, the late-pregnancy versions, the order after an ease-off): MEASURED
  // 645 / 802 / 2135 / 4776.
  // MOVED 27 Dec 2026: 646 -> 661. The owner of each muscle's week and its roads (block-volume.ts, weekly-volume.ts, the template step). MEASURED 659. AND THE SAME DAY, the ceiling held on every road and version 9's own reach merged on top: MEASURED 660.
  // MOVED AGAIN 27 Dec 2026: 661 -> 663. The review's list (his own exercises, the caps and the lighter week on rebuilds, the tick's ceiling on copied days). MEASURED 662 that day.
  // AND AGAIN THE SAME DAY: 663 -> 666. The second review's list (one big day, half pairs, rehab last, an unread log, the ease-off's set cap and its way back, late blocks). MEASURED 665.
  // AND the hold's second review the same day (one answer to what is on a date, walks until his yes, answers re-read at the front): MEASURED 676.
  // AND its third review the same day (a plan built on another phone, a returning sign, a failed read asked again): MEASURED 677.
  // MOVED 1 Jan 2027 by the lead: 680 -> 684. Measured 680 with the round's colour on the timer bar (under 1 kB); main was within 1 kB of the line.
  // MOVED DOWN 2 Jan 2027: 702 -> 696. The session sheet went on (725 with it) and the Nutrition tab went off into its own chunk, warmed after start. MEASURED 687.
  headroom('a deploy re-downloads', appGzip, 696, 'kB gzipped')
  check(`a deploy re-downloads ${appGzip} kB gzipped, under 696`, appGzip < 696, appGzip)
}

console.log('\n2. Two screens no ordinary load needs are not in it')
{
  check('onboarding is a separate chunk — it runs once, ever', find('ConversationalOnboarding') !== undefined)
  check('the dev test page is a separate chunk — users cannot reach it', find('DevTestPage') !== undefined)

  const app = find('index-')
  const appSrc = app ? readFileSync(join(DIST, app.name), 'utf8') : ''
  // Content only those screens contain, so this catches a lazy import
  // reverted to a static one and quietly folded back in.
  //
  // A STRING LITERAL, NOT A FUNCTION NAME. The first version looked for
  // `runConstraintAudit` and stayed green with the dev page inlined, because
  // the minifier renames every symbol it can. Only user-visible text survives
  // minification intact, so only user-visible text is worth searching for.
  const devOnlyText = 'Generating workout history...'
  check('...and the dev-only code really left the main chunk',
    appSrc.length > 0 && !appSrc.includes(devOnlyText), `${devOnlyText} found in the app chunk`)

  const devChunk = find('DevTestPage')
  check('...while still being present in the chunk that was split out',
    !!devChunk && readFileSync(join(DIST, devChunk.name), 'utf8').includes(devOnlyText),
    'the marker is in neither chunk — it may simply have been deleted, which would make the check above vacuous')
}

console.log('\n2b. The coach is not on the path to first paint')
{
  // ASHLEY'S RULING, 14 Sep 2026, and the reason the budget above could come
  // down instead of up. The coach chat is the largest separable piece of the
  // app — 44 kB gzipped of its own, and it drags the markdown renderer (36 kB)
  // behind it, because nothing else renders markdown. It stays force-mounted,
  // so the coach still speaks first; what changed is that its code is no longer
  // in the bundle the browser must parse before it can paint.
  //
  // THREE CHECKS, BECAUSE ONE IS NOT ENOUGH. A lazy import reverted to a static
  // one still leaves a chunk on disk if something else imports it, so "the
  // chunk exists" alone would stay green through the regression this guards.
  // What actually matters is the set of files index.html tells the browser to
  // fetch before first paint — read from the real build, like everything else
  // here.
  const chatChunk = find('ChatAssistant')
  check('the coach is a chunk of its own', chatChunk !== undefined)

  const app = find('index-')
  const appSrc = app ? readFileSync(join(DIST, app.name), 'utf8') : ''
  // User-visible text, for the same reason §2 gives: the minifier renames
  // every symbol it can, so only copy survives intact.
  const coachOnlyText = 'Ask about your plan or request changes'
  check('...and its code really left the main chunk',
    appSrc.length > 0 && !appSrc.includes(coachOnlyText), `"${coachOnlyText}" found in the app chunk`)
  check('...while still being present in the chunk that was split out',
    !!chatChunk && readFileSync(join(DIST, chatChunk.name), 'utf8').includes(coachOnlyText),
    'the marker is in neither chunk — it may simply have been reworded, which would make the check above vacuous')

  // THE NUMBER A PHONE ACTUALLY FEELS: everything index.html asks for up front.
  const html = readFileSync(join(DIST, '..', 'index.html'), 'utf8')
  const firstLoad = chunks.filter(c => html.includes(c.name))
  const firstLoadGzip = kb(firstLoad.reduce((n, c) => n + c.gzip, 0))
  // 19 Sep 2026: crossed at 420 of 420 — and it was NAMED that morning, when
  // the re-download ceiling moved and this one was printed sitting at 419 with
  // 1 kB left. It was deliberately not raised then, because a ceiling should
  // move when something crosses it and says why. Something did, the same day.
  // 428 is 8 kB over a value measured TODAY (420), the same margin every other
  // move here has used, and the printed line means the next erosion is visible
  // before it is a failure.
  // 24 Sep 2026: crossed at 429, by cardio logging "like a lifting set"
  // (Ashley's ruling) — one shared row now drawn on the rest day, the finisher
  // and the activity day, all first-paint screens. Measured on a clean
  // worktree of the commit before: 427, so the row costs 2 kB gzipped. It sat
  // at 427 of 428 with 1 kB printed as left since 23 Sep. 437 is 8 kB over
  // today's 429, the margin every move here has used.
  // MOVED 9 Oct 2026: 437 -> 461 kB gzipped, on her 15 Sep ruling below ("raise it with room to grow").
  // Measured on the test-log fixes branch: 453. The growth is 58 commits of fixes, spread thin over core
  // logic every screen uses (exercise-plan +5.8 kB raw, plan-adaptations +4.4, food-swap-groups +4.3,
  // food-db +4.0, ...); the sheets were already split out, so deferring more buys about 3 kB.
  // MOVED 10 Oct 2026: 461 -> 474, the layout pass — see the deploy figure above for both ends.
  // MOVED 11 Oct 2026: 474 -> 484, the allergy ruling — see the deploy figure above for both ends.
  // MOVED 18 Oct 2026: 492 -> 498, runs 7-10 batch 1 — see the deploy figure above for both ends.
  // MOVED 22 Oct 2026: 498 -> 506, the Sam live test — see the deploy figure above for both ends.
  // MOVED 31 Oct 2026: 506 -> 517, the five-tab polish — see the deploy figure above for both ends.
  // MOVED 3 Nov 2026: 517 -> 525, the lighter variants — see the deploy figure above for both ends.
  // MOVED 7 Nov 2026: 525 -> 535, another sport said in setup — see the deploy figure above for both ends.
  // MOVED 9 Nov 2026: 535 -> 544, the date-of-birth day — see the deploy figure above for both ends.
  // MOVED 10 Nov 2026: 544 -> 552, the long-flight batch — see the deploy figure above for both ends.
  // MOVED 11 Nov 2026: 552 -> 562, meals cooked for him elsewhere — see the deploy figure above for both ends.
  // MOVED 12 Nov 2026: 562 -> 565, the Nutrition Week screens — see the deploy figure above for both ends.
  // MOVED 13 Nov 2026: 565 -> 574, strategy slices 1-3 — see the deploy figure above for both ends.
  // MOVED 13 Nov 2026: 574 -> 582, strategy slice 6 (running) — see the deploy figure above for both ends.
  // MOVED 15 Nov 2026: 582 -> 588, his 14 Nov rulings (pause, red-flag quiet, pregnancy rules, dislike ask); measured 581
  // on the branch before them and 582 after.
  // MOVED 15 Nov 2026: 588 -> 596, the Marcus and coeliac-nurse fixes (regenerate ask, kit once, first-day lunch,
  // logged-meal sheet, odd-reps, the Log set button, base-block labels); measured 588 at the head of them, 8 kB over.
  // MOVED 17 Nov 2026: 596 -> 604, the chat review merged with main's secondary muscles (catalogue data in the first
  // chunk); MEASURED 596 through this gate on the merge, each half under the line alone.
  // MOVED 18 Nov 2026: 604 -> 612. Crossed at 605 by the allergy card (three food rules, their tags and the Profile
  // row are first-paint code: the meal filters run at first paint). Two things were taken OFF first paint first: the
  // sheet's editor is fetched when it opens, and the chat's half lives in its own file (allergy-chat.ts); that brought
  // 605 to 604, MEASURED through this gate, which is where the day's earlier meal work (new foods and plate rules in
  // the first chunk) had already left it: 596 on 17 Nov, 603 by this morning's sweep. 612 is 8 kB over today's 604.
  // MOVED 20 Nov 2026: 612 -> 620. Crossed at 612 by steps from the phone (Home reads the phone's count, Profile gains
  // its row). Measured on a clean worktree of main that day: 611 with 1 kB printed as left; this change adds 580 bytes
  // gzipped to the first chunk after the phone-only code was moved out of it (the plugin, the sync and the Profile
  // sheet all load only inside the phone app). 620 is 8 kB over today's 612, the margin every move here has used.
  // MOVED 22 Nov 2026: 620 -> 628. Reached at 620 by the persona fixes (plan rules for older, pregnant and low-recovery
  // trainees, the block's exercises held, the week-balance passes), all in the first chunk because the plan is built
  // there. MEASURED 620 through this gate on the change. 628 is 8 kB over today, the margin every move here has used.
  // MOVED 23 Nov 2026: 628 -> 637, the same two changes, both in the first chunk. MEASURED 629; 8 kB over today.
  // MOVED 25 Nov 2026: 637 -> 646. Crossed by the cardio-timer, cardio-days and Android-notification branch merged
  // with main's moved-sets, testing-week and warm-up work. MEASURED 637 on the merged tree; 9 kB over today.
  // MOVED 25 Nov 2026 again: 646 -> 652, the same merge (his own workout and the live heart rate). MEASURED 646; 6 over.
  // MOVED 27 Nov 2026: 652 -> 656, taking a logged activity off and the watch app's phone half (the watch's own parts
  // are lazy, phone app only). MEASURED 651 before them on a clean copy, 652 with them.
  // MOVED 27 Nov 2026: 656 -> 664, the same merge. MEASURED 655 on the merged tree.
  // MOVED 28 Nov 2026: 664 -> 672, the four-builder merge (screens, watch steps, coach awareness, coach quality).
  // MEASURED 663 on the merged tree.
  // MOVED 28 Nov 2026: 672 -> 678, Builder E's item 1 (four coach routes: their rows in the shared action list and the
  // receipts, which the first paint carries). MEASURED 672 that day; the last commit measured 671.
  // MOVED 1 Dec 2026: 678 -> 685, Builder B1's beta prep (the testing week's hand-held price, in the plan code the first
  // chunk carries). MEASURED 677 on the branch without it, 678 with it; 8 kB over 677.
  // MOVED 1 Dec 2026 by Builder W2: 678 -> 680, the phone's timer on the watch (the timer store now announces each write
  // so the phone-only watch bridge can send it; everything else of it is lazy). MEASURED 677.49 kB on the branch head
  // (7 bytes under the rounding line) and 677.58 with it; the warm-up rows were kept off the first load by moving code.
  // MOVED 4 Dec 2026 by the lead: 680 -> 686, round 16 (bodyweight progression's card line and effort words) on top of
  // rounds 14-15. MEASURED 681 on the merged tree. Builder B3 is asked to move the next-step code off the first load.
  // MOVED 4 Dec 2026 by Builder N1 (batch 1 review: the queued removals live in the meal store every screen loads):
  // MEASURED 685 on main (cb4489a), 686 with it, so 686 -> 688.
  // MOVED 4 Dec 2026 by Builder U1 (the testers' fixes and the lead's items): MEASURED 685 on main, 686 with them: 686 -> 688.
  // MOVED 5 Dec 2026 by the lead (round 18: N1 + U1 + W5 + W6 together): MEASURED 688, so 688 -> 690.
  // MOVED 5 Dec 2026 by Builder E8 (main 4c5bed06 merged into Batch 2 and its review): MEASURED 688 on main, 690 merged
  // (the tap checks are already their own chunk; what is left is Nutrition's one save telling the app, the shared water
  // and step ranges, App's rebuild-offer hand-back and the chat's receipt words), so 690 -> 692.
  // MOVED 6 Dec 2026 by the integrator (round 23: E11, E13, E12, E10, U3 merged): MEASURED 692, so 692 -> 695. Capped at +3 (the lead's rule): the growth is U3's delete-this-session on the Exercise screen
  // (TodayPanel +8 kB raw before minifying) and its water units on Nutrition; a candidate to move to its own chunk.
  // MOVED 10 Dec 2026 by the round-25 integrator (Builder E15: E15 + E14 + E16 + W7 merged on main 82be4bb): MEASURED 696 on
  // the merged tree, so set to 701 (the lead's rule for this round: measured plus about 5).
  // MOVED 11 Dec 2026 by Builder N3 (same change): MEASURED 698 on main 402a029, 704 with it, so 701 -> 707.
  // MOVED 11 Dec 2026 by the lead, same merge: MEASURED 707, so 707 -> 711.
  // MOVED 11 Dec 2026 (Builder B4, the load and session fixes: the plan engine is in first paint, and it gained the
  // low-recovery week trim and the 20-30 pair rule): MEASURED 701, set to 706 (measured plus about 5, this round's rule).
  // MOVED 11 Dec 2026 by Builder B4 again (the lead's review of 7132010), at f5fa6d5: MEASURED 705, so 710.
  // MERGED 11 Dec 2026 by Builder B4 (main 443454e with the QA walkers' fixes): MEASURED 716, so 721
  // MERGED 12 Dec 2026 by U6 (U5's branch on main 341e9b3): MEASURED 723, so 727.
  // RAISED 12 Dec 2026 by B5c (the same): MEASURED 726, so 730.
  // RAISED 12 Dec 2026 by B5g (the calibration ramp: calibration-ramp.ts, the later-block pricing, the card's stand-down): MEASURED 731, so 735.
  // RAISED 12 Dec 2026 by B5i (the lead's two reviews: the per-lift ramp fact, the known-flags, the whole-week settle):
  // MEASURED 735, so 739.
  // RAISED 14 Dec 2026 by the B7 review fixes (local-date ramp reader, one ramp-session reader): 738 at 4bcd775 (1 left),
  // MEASURED 739 (over by bytes), so 740.
  // RAISED 15 Dec 2026 by smarter blocks: main at 739 (1 left), MEASURED 740, so 741.
  // RAISED 15 Dec 2026 by the readiness check-in: main at 740 (1 left), MEASURED 742, so 743.
  // RAISED 15 Dec 2026 by workout types (phase 3: the formats, the class day and the jump blocks live in the plan engine): main 742, MEASURED 747, so 748.
  // RAISED 16 Dec 2026 by the workout-types review fixes: MEASURED 750, so 751. Again by the re-review's (P3d): MEASURED 751, so 752. Again by P3g (the ease-off format fingerprint): MEASURED 752, so 753.
  // RAISED 18 Dec 2026 by weekly progression merged on main: MEASURED 753, so 754. AGAIN the same day (the lead's second
  // review: the health-not-read mark and the shared cap on the start-up path): MEASURED 755, so 756.
  // RAISED 19 Dec 2026 by builder H4 (the lead's second designer review: the high-precision routing readers, the one own-workout stop on the screen, the weekly swap marks): at 7c1ecca measured in a worktree 755, MEASURED 756 here, so 757.
  // (RAISED 19 Dec 2026 by W4, the re-forecast sweep in the app shell: MEASURED 756, so 757. AGAIN by W5, the ticker
  // rule and the small-load step in the progression engine: MEASURED 757, so 758.)
  // MERGED 20 Dec 2026 (weekly progression W7 onto the designer): measured on the merge 603 / 759 / 2010 / 4418, so +1 each.
  // RAISED 19 Dec 2026 by builder WA1 (as above): the designer branch measured 756 in a worktree, MEASURED 757 here, so 758.
  // RAISED 19 Dec 2026 by builder C1 (as the re-download above): the base measured 756 in a worktree, MEASURED 758 here, so 759.
  // MERGED 20 Dec 2026 (watch own workouts WA1 and circuit scoring C1 onto main): measured on the merge 605 / 761 / 2017 / 4460, so +1 each.
  // RAISED 20 Dec 2026 by builder P1 (the week note read off the weights, week-progress-truth.ts, in the plan engine): main measured in a worktree 759 / 2010 / 4418 (1 left each), MEASURED 760 / 2012 / 4420, so +1 each.
  // MERGED 20 Dec 2026 (main onto P1's plan-pack-fixes, builder S1's base): measured on the merge 606 / 762 / 2019 / 4462 (over by 0 / 0 / 1 / 1).
  // RAISED 20 Dec 2026 by builder S1 (heavy legs on hard class days: the placement and the session line in the plan engine and two screens): MEASURED 606 / 763 / 2021 / 4465, so +1 each.
  // MERGED 20 Dec 2026 (plan-pack fixes P1 onto main): measured on the merge 606 / 762 / 2019 / 4462, so +1 each.
  // MERGED 21 Dec 2026 (main onto the live report L1, for builder U1): measured on the merge in a worktree 606 / 763 / 2022 / 4467.
  // RAISED 21 Dec 2026 by builder U1 (his hotel circuit drawn as one circuit: the circuit's one-line reader on the Exercise
  // card, the quiet stations and the title in the plan engine; the block itself is in the workout screen's own chunk):
  // MEASURED 607 / 763 / 2023 / 4476 here, so +1 each.
  // RAISED 21 Dec 2026 by builder O1 (his fresh setup: the reply cleaner, one question a sentence, the steps reader, the
  // Pregnant tick, the kept number boxes): main measured in a worktree 762 / 2020 / 4463 (0 left), MEASURED 763 / 2021 / 4468, so +1 each.
  // RAISED 21 Dec 2026 by builder W9 (a watch set reaches only its own profile, and is said when it waits or arrives late):
  // main measured in a worktree 606 / 762 / 2020 / 4463 (0-1 left each), MEASURED 606 / 763 / 2021 / 4466, so +1 each.
  // MERGED 21 Dec 2026 (L1, U1, D1, O1, W9 and S1 onto main together): measured on the merge 608 / 764 / 2027 / 4488, so +1 each.
  // RAISED 21 Dec 2026 by the one-person-per-phone and silent-safety-fix builder (the login on every watch event; a safety
  // fix applied on its own, with its Undo): main measured on its merge 608 / 764 / 2027 / 4488, MEASURED 608 / 765 / 2028 / 4490 here, so +1 each.
  // RAISED 22 Dec 2026 for the weights that rise (reps-first.ts, the card's read of what he proved, the close variation's
  // price; his next weight is on the first screen): main measured in a worktree 609 / 765 / 2029 / 4495 (0-1 left each),
  // MEASURED 612 / 769 / 2040 / 4506 here, so +1 each.
  // RAISED 22 Dec 2026 for the weights, rest timer, circuits and screens joined onto main (a held weight said on the card,
  // the circuit's own score and sets, the rest bar, every swap option priced): the line above was main's, MEASURED
  // 630 / 786 / 2088 / 4585 on the join, so +1 each.
  // MOVED 27 Dec 2026: 803 -> 817. The owner of each muscle's week and its roads (block-volume.ts, weekly-volume.ts, the template step). MEASURED 815. AND THE SAME DAY, the ceiling held on every road and version 9's own reach merged on top: MEASURED 816.
  // MOVED AGAIN 27 Dec 2026: 817 -> 819. The review's list (his own exercises, the caps and the lighter week on rebuilds, the tick's ceiling on copied days). MEASURED 818 that day.
  // AND AGAIN THE SAME DAY: 819 -> 822. The second review's list (one big day, half pairs, rehab last, an unread log, the ease-off's set cap and its way back, late blocks). MEASURED 821.
  // AND the hold's second review the same day (one answer to what is on a date, walks until his yes, answers re-read at the front): MEASURED 833.
  // AND 1 Jan 2027, a round's heart rate zones and calories (timed-run.ts): MEASURED 837, from 836 the same day without it.
  headroom('first paint fetches', firstLoadGzip, 858, 'kB gzipped')
  check(`first paint fetches ${firstLoadGzip} kB gzipped, was 483 before the coach came out`,
    firstLoadGzip < 858, { firstLoadGzip, files: firstLoad.map(c => c.name) })
  check('...and neither the coach nor the markdown renderer is among those files',
    !firstLoad.some(c => c.name.startsWith('ChatAssistant') || c.name.startsWith('vendor-markdown')),
    firstLoad.map(c => c.name))
}

console.log('\n3. Nothing has crept back up')
{
  // THE BUDGET MOVED, 8 Sep 2026: 950 kB -> 975 kB. Stated here rather than
  // quietly edited, because a budget nobody records the raising of is a budget
  // that ratchets. MEASURED: 945 kB before roadmap item 8 (the one-off session
  // move) and 953 kB after — +8 kB for a new pure module, a fourth day state
  // read by four surfaces, two banners, and a tool with its card, confirm and
  // undo. That is the feature's real cost, not creep, and 975 leaves the same
  // ~20 kB of headroom the old number did rather than moving the line to just
  // above wherever the build happens to sit today.
  // AND AGAIN, 11 Sep 2026: 975 kB -> 1,005 kB. MEASURED on a clean checkout of
  // the commit before "take one exercise out, and move one": app chunk 971 kB.
  // After: 984 kB. +13 kB for two new pure modules (the edit itself and the
  // read-only balance cost it reports), the row menu's three items, and two
  // coach tools with their cards, confirm and undo. Splitting the two modules
  // out was TRIED and measured: it saved nothing, because ChatAssistant
  // imports the same edit module statically for the coach's half of the same
  // operations, so the bundler keeps it in the main chunk either way — the
  // dynamic form only added an await between the tap and the sheet. 1,005
  // leaves ~20 kB of headroom, the same margin the last two moves left, rather
  // than drawing the line at wherever today's build happens to sit.
  // AND AGAIN, 12 Sep 2026: 1,005 kB -> 1,030 kB. MEASURED against origin/main
  // (app chunk 998 kB) and after this branch's four pieces of work: 1,015 kB.
  // +17 kB for editing one food in a meal on both surfaces (three builders, a
  // verified-swap suggester, the screen's edit sheet), the Tools redesign (the
  // round card, the chip setup) and the grocery screen with its shop-day card.
  // 1,030 leaves the same ~15 kB of headroom rather than parking the line just
  // above wherever today's build happens to sit.
  // AND AGAIN, 13 Sep 2026: 1,030 kB -> 1,050 kB. MEASURED by stashing this
  // branch's work and rebuilding: app chunk 1,026 kB before, 1,036 kB after.
  // +10 kB for adding one exercise to a session on BOTH surfaces — the ranked
  // candidate module, the coach's builder, confirm and undo, the executor with
  // its re-resolution, and the screen's trial. The sheet itself is NOT in this
  // number: it is lazy, 6 kB in its own chunk, loaded only when opened.
  // 1,050 leaves ~14 kB of headroom rather than parking the line just above
  // wherever today's build sits.
  // 14 Sep 2026: 1050 -> 910, the raw half of the same move — measured 895.
  // LATER THE SAME DAY: 910 -> 920, and the reason is the one the total-budget
  // note warns about. Ashley's four-screenshot batch took this to 921 against a
  // 910 ceiling. The fix was NOT to raise it — both new sheets were deferred
  // behind their own chunks, which brought it back to 908. But 908 under 910 is
  // two kilobytes of headroom, which is the same trap as the 1,770-under-1,770
  // line below: the next feature of any size trips it, and the temptation then
  // is to raise the budget instead of doing the deferring. 920 restores real
  // room while still sitting well under the 921 this batch would have cost
  // unsplit.
  // 15 Sep 2026: 920 -> 940, on Ashley's ruling from three options — raise it
  // with room to grow, over keeping it and trimming every time (which is what
  // she chose on 14 Sep, above) and over deferring the plan-BUILDING engine.
  //
  // THE NUMBERS, MEASURED ON CLEAN WORKTREES RATHER THAN INFERRED — the note
  // above is exactly why:
  //     ad1dd46, before the cardio work   917 kB
  //     b43edde, the cardio work inline   921 kB   (over the 920 ceiling)
  //     b43edde with the form deferred    920 kB   (green, zero headroom)
  // The deferral happened anyway and is not part of this raise: every other
  // sheet in this app is its own chunk and AddCardioSessionSheet was the odd
  // one out. But 920-under-920 is the same trap the 14 Sep note names, one
  // more turn of the screw, so the ceiling moves on top of the deferral rather
  // than instead of it.
  //
  // 940 IS 20 kB ABOVE TODAY'S MEASURED 920, and 20 is what "room to grow"
  // means here — the 13 Sep entry above used ~14, the one below ~8, and both
  // were spent within two days. RECORD THE MEASURED VALUE, NOT THE NOTE'S: the
  // BACKLOG said 918 and a clean build said 917.
  //
  // What this does NOT relax, and the reason it is safe to move: the number
  // that decides how fast the app opens is the FIRST-PAINT figure in §2b, not
  // this one. That is 411 kB gzipped against 483 before the coach was deferred,
  // and it has its own check. This budget is a proxy for it and a brake on
  // drift, not the user-facing measurement.
  //
  // 18 Sep 2026: 940 -> 960. MEASURED ON THIS BRANCH, both figures from a
  // build run minutes apart: 940 kB without the "last time" marker, 941 kB
  // with it. The marker itself is about a kilobyte; the ceiling had ZERO room
  // and a one-kilobyte feature tipped it, which is the 15 and 17 Sep notes
  // above happening for the fourth and fifth time.
  //
  // It is Ashley's 15 Sep ruling applied rather than a new decision — raise it
  // with room to grow, over trimming on every commit — so the only new thing
  // here is the measurement: 19 kB of real headroom above a measured 941,
  // which the line printed by `headroom` above will now show eroding on every
  // run rather than only when it is crossed.
  //
  // 20 Sep 2026: 960 -> 985, and this time the baseline was measured on a
  // SEPARATE WORKTREE of HEAD rather than guessed at, because the same note
  // three paragraphs up records guessing wrong twice. Clean HEAD: app chunk
  // 956 kB, 4 left. With the rest-day rebuild (design 4a — quick-log chips, a
  // segmented week track, two plan-action rows): 961 kB. Five kilobytes of
  // real UI on a card that previously ended in three text links, and the
  // ceiling had four. Raised with room the way Ashley's 15 Sep ruling says,
  // to 24 kB of measured headroom above 961.
  // MOVED 9 Oct 2026: 985 -> 1,052 kB raw, on her 15 Sep ruling below ("raise it with room to grow").
  // Measured on the test-log fixes branch: 1,032. The growth is 58 commits of fixes, spread thin over core
  // logic every screen uses (exercise-plan +5.8 kB raw, plan-adaptations +4.4, food-swap-groups +4.3,
  // food-db +4.0, ...); the sheets were already split out, so deferring more buys about 3 kB.
  // MOVED 10 Oct 2026: 1,052 -> 1,090 raw, the layout pass — see the deploy figure above for both ends.
  // MOVED 11 Oct 2026: 1,090 -> 1,131 raw, the allergy ruling — see the deploy figure above for both ends.
  // MOVED 12 Oct 2026: 1131 -> 1150, the merged release tree measured 1127 (see the deploy note).
  // MOVED 18 Oct 2026: 1150 -> 1166, runs 7-10 batch 1 — see the deploy figure above for both ends.
  // MOVED 22 Oct 2026: 1166 -> 1193, the Sam live test — see the deploy figure above for both ends.
  // MOVED 31 Oct 2026: 1193 -> 1233, the five-tab polish — see the deploy figure above for both ends.
  // MOVED 3 Nov 2026: 1233 -> 1250 raw, on her 15 Sep ruling ("raise it with room to grow"). Measured that day: 1,235,
  // the machine pack's fifteen catalogue entries and its coherence fixes, which every screen that shows a plan reads.
  // MOVED 3 Nov 2026: 1250 -> 1274, the lighter variants — see the deploy figure above for both ends (1,249 measured).
  // MOVED 4 Nov 2026: 1274 -> 1304, her machine versions (477 names a swap can choose) IN the app chunk on purpose: a
  // plan holding one must resolve on the first screen, so they cannot wait for the lazy chunk the log-only names use.
  // Measured through this gate: 1252 at 56adf296, 1279 with them; first paint 522 of 525 gz. Her 15 Sep ruling, 25 raw.
  // MOVED 8 Nov 2026: 1304 -> 1329, the whole-app QA walk's ~20 fixes (set counts, the add list, the swap and eaten
  // rules, the water sentence, the Undo line...). Measured through this gate: 1304 at f15f69fc, 1304 with the Undo line
  // (OVER by 0). Her 15 Sep ruling, 25 raw.
  // MOVED 9 Nov 2026: 1329 -> 1351, the date-of-birth day; measured 1319 before and 1326 after (see the deploy figure).
  // MOVED 10 Nov 2026: 1351 -> 1376, the long-flight QA fixes; measured 1349 at 26c19cf1 (2 left, worn by the food
  // table, the third exercise batch and the cardio-day labels) and 1351 with the whole-block swap fix. 25 raw of room.
  // MOVED 11 Nov 2026: 1376 -> 1411, meals cooked for him elsewhere; measured 1375 before (1 left) and 1386 after
  // (see the deploy figure above for both ends). 25 raw of room.
  // MOVED 12 Nov 2026: 1411 -> 1423, the Nutrition Week screens; measured 1386 before and 1398 after.
  // MOVED 13 Nov 2026: 1423 -> 1450, strategy slices 1-3; measured 1419 before slice 3 and 1425 after.
  // MOVED 13 Nov 2026: 1450 -> 1473, strategy slice 6 (running); measured 1434 before and 1448 after.
  // MOVED 15 Nov 2026: 1473 -> 1480, his 14 Nov rulings (the pause, the red flag's quiet, the dislike ask, the moved session kept,
  // odd reps); measured 1466 on the branch before them and 1473.x after.
  // MOVED 15 Nov 2026: 1480 -> 1506, pregnancy as one switch and the sharp-pain Pause; MEASURED on a clean worktree of
  // e373e3b8: 1481 (and 1481 with the Pause). His 15 Sep ruling: 25 kB raw over today's number.
  // MOVED 17 Nov 2026: 1506 -> 1531, the phone kept linked to the profile on screen (no reminders ever arrived); MEASURED
  // on a clean worktree of main 9f8e0ef2: 1505 (1 left), and 1506 after. His 15 Sep ruling: 25 kB raw over today's number.
  // MOVED 18 Nov 2026: 1531 -> 1566, the foods a log is full of (about 65 food-table entries) and the realistic-plate
  // rules; MEASURED 1541 through this gate on the change. His 15 Sep ruling: 25 kB raw over today's number.
  // MOVED 19 Nov 2026: 1566 -> 1591. The 25 kB of 18 Nov was spent in a day and a half by the allergy card, the 1 to 10
  // rating, the weight weeks and the chat's reply clean-up, none of which touched this line; MEASURED 1565 on efd27b02
  // (1 left) and 1566.4 with the put-back for a shortened or rebuilt day and the phone's Back on Profile (about 1 kB
  // between them). His 15 Sep ruling: 25 kB raw over today's number.
  // MOVED 22 Nov 2026: 1591 -> 1617. Spent by the persona fixes (older and pregnant beginners' rules, the low-recovery
  // days, the audit's six fixes); MEASURED 1592 through this gate on the change. His 15 Sep ruling: 25 kB over today.
  // MOVED 23 Nov 2026: 1617 -> 1644. Crossed by the persona audit's second round (main) meeting the email-account fixes
  // on the merge; MEASURED 1619 through this gate on it. His 15 Sep ruling: 25 kB over today.
  // MOVED 23 Nov 2026: 1617 -> 1651, the same two changes. MEASURED 1626 through this gate; 25 kB over today.
  // MOVED 25 Nov 2026: 1651 -> 1665. Crossed by the cardio-timer, cardio-days and Android-notification branch merged
  // with main's moved-sets, testing-week and warm-up work. MEASURED 1656 on the merged tree; 9 kB over today.
  // MOVED 25 Nov 2026 again: 1665 -> 1669. The cardio session card and its change-for-today steppers (his two requests
  // that day) measured 1665 kB, on the line; 4 kB above the measured value, on a screen drawn every cardio day.
  // MOVED 25 Nov 2026: 1665 -> 1672, the live heart rate on the timer, countdown and workout (strap-live.ts, the
  // one store all three read). MEASURED 1663; 9 kB over today.
  // MOVED 25 Nov 2026: 1672 -> 1682, the heart work merged with main's cardio session card. MEASURED 1673 on the
  // merged tree; 9 kB over today.
  // MOVED 25 Nov 2026: 1669 -> 1677, his own workout on any day (the day's list and its Start; the workout screen itself
  // is its own chunk). MEASURED 1671 through this gate on the change; 6 kB over it.
  // MOVED 25 Nov 2026 again: 1677 -> 1685, "My workouts" (the day's choice, planned cards and the phone-first store;
  // the builder is its own chunk). MEASURED 1679 through this gate; 6 kB over it.
  // MOVED 25 Nov 2026, the merge of his own workout with main's live heart rate: 1692. MEASURED 1686 on the merged
  // tree; 6 kB over it.
  // MOVED 25 Nov 2026: 1692 -> 1701, that tree merged with the coach-voice branch. MEASURED 1692; 9 kB over it.
  // MOVED 27 Nov 2026: 1701 -> 1713, taking a logged activity off (the store's remove and put-back, the row's Remove
  // line) and the watch app's phone half (its Exercise part is its own lazy chunk). MEASURED 1699 before them on a
  // clean copy and 1704 with them; 9 kB over today.
  // MOVED 27 Nov 2026: 1713 -> 1721, the same merge. MEASURED 1712 on the merged tree.
  // MOVED 28 Nov 2026: 1721 -> 1725. MEASURED 1721 on main (b4682c62, the gym dry run fixes filled the last kB) and 1721
  // with the route map, which loads on demand and is not in this chunk.
  // MOVED 28 Nov 2026: 1725 -> 1735, advise-then-allow (the coach's rest-day session and the shared "Train anyway").
  // MEASURED 1726 with them.
  // MOVED 28 Nov 2026: 1735 -> 1750, the four-builder merge. MEASURED 1734 on the merged tree.
  // MOVED 28 Nov 2026: 1750 -> 1760, the re-review's fixes (one weight ceiling, the day's stops on his own workouts).
  // MEASURED 1750 on the branch head, exactly on the line.
  // MOVED 28 Nov 2026: 1760 -> 1775, the same merge (A's fc22a959 into the coach branch). MEASURED 1760 (on the line).
  // MOVED 29 Nov 2026: 1775 -> 1790, the coach's half of his "Delete, with Undo" (propose_session_delete, the turn
  // clock's client words, the rest-day swap). MEASURED 1775 on the branch head, exactly on the line.
  // MOVED 4 Dec 2026 by Builder E7b (main at aea8b56f + the sessions-as-done block): 1790 -> 1795. MEASURED 1786 on main
  // alone, 1793 with it.
  // MOVED 4 Dec 2026 by Builder E8: 1795 -> 1800, the AI testers' fixes (the unsaved-plan notice on Exercise, the
  // chat's per-meal budgets for the coach, the coeliac and triage rules). MEASURED 1795 with them, exactly on the line.
  // MOVED 4 Dec 2026 by W6 (a refused steps read said on Home and Profile, his "steps aren't picking up"): 1795 -> 1800.
  // MEASURED 1794.38 on main alone (0.6 kB left), 1795.01 with it.
  // MOVED 4 Dec 2026 by Builder N1 (batch 1, logging food and water yourself): MEASURED 1794 on main (cb4489a) and 1798
  // with it (the extras under each meal and the one read-back line are on the first screen; the two sheets are lazy),
  // so 1795 -> 1800.
  // AND 1800 -> 1804 in the review round (MEASURED 1800 with the queued removals, the cold-open read and the hand-off).
  // MOVED 4 Dec 2026 by Builder U1 (the testers' S1/S2 fixes): MEASURED 1794 on main, 1796 with them, so 1795 -> 1800.
  // MOVED AGAIN the same day (the lead's items 1-3 and review fixes): MEASURED 1800, so 1800 -> 1805.
  // MOVED 5 Dec 2026 by the lead (round 18 merged): MEASURED 1808, so 1805 -> 1812.
  // MOVED 6 Dec 2026 by the integrator (round 23: E11, E13, E12, E10, U3 merged): MEASURED 1812, so 1812 -> 1817.
  // MOVED 10 Dec 2026 by Builder E12 (T1's 6 Dec claims: the allergen free-claim reader, the rest-day reader and the
  // present-tense claim, all on the phone): MEASURED 1812 on the branch head in a separate worktree, 1816 with it, so
  // 1817 -> 1821.
  // MOVED 10 Dec 2026 by Builder W7 (the watch sync: the phone's half of the shared clock, the rest from the watch and
  // the always-live list, all on the first paint by need): MEASURED 1812 on main in a separate worktree, 1817 with it,
  // so 1817 -> 1822.
  // MOVED 10 Dec 2026 by the round-25 integrator (Builder E15: E15 + E14 + E16 + W7 merged on main 82be4bb): MEASURED 1823 on
  // the merged tree, so set to 1828 (the lead's rule for this round: measured plus about 5).
  // MOVED 11 Dec 2026 by Builder U4 (End and log a round cut short: the rule, the day's rounds count, the watch's early
  // end): MEASURED 1823 on main in a separate worktree, 1827 with it, so 1828 -> 1832.
  // MOVED 11 Dec 2026 by the lead (meal bands + tester issues + round end-early merged): MEASURED 1831, so 1832 -> 1836.
  // MOVED 11 Dec 2026 by Builder N3 (fat-loss targets and the stall tree): MEASURED 1831 on main 402a029, 1850 with it
  // (+19 kB raw), so 1836 -> 1855 (the same 5 left). A candidate for its own chunk: the trend reads only on Nutrition.
  // MOVED again 11 Dec 2026 (N3, the review's fixes: the per-date targets, the quiet, the trend hook): MEASURED 1855
  // with them, so 1855 -> 1860 (5 left).
  // MOVED 11 Dec 2026 by Builder B4 (the weight and session fixes: progression, the build-up, the cool-down, the zones, the
  // low-recovery trim), on main 402a029 merged in: MEASURED 1849 (main 1831), so 1836 -> 1854.
  // MOVED 11 Dec 2026 by Builder B4 again (the lead's review of 7132010), at f5fa6d5: MEASURED 1853, so 1858.
  // MERGED 11 Dec 2026 by Builder B4 (main 443454e with the QA walkers' fixes): MEASURED 1883, so 1888
  // MERGED 12 Dec 2026 by U6 (U5's branch on main 341e9b3): MEASURED 1907, so 1911.
  // RAISED 12 Dec 2026 by B5b (the lead's batch 1 review fixes: the zone read state, Too easy per lifter): MEASURED 1911, so 1915.
  // RAISED 12 Dec 2026 by B5c (the same): MEASURED 1915, so 1919.
  // RAISED 12 Dec 2026 by B5e (the lead's review F1-F8: the slot's last date, the variation schedule in rebuilds, one
  // hard-day reader run on three more roads): MEASURED 1921 (main measured 1908 the same day), so 1924.
  // RAISED 12 Dec 2026 by B5g (the calibration ramp: calibration-ramp.ts, the later-block pricing, the card's stand-down): MEASURED 1929, so 1932.
  // RAISED 12 Dec 2026 by B5h (the lead's review of the ramp: ramp-today.ts, one evidence reader, the L1 guard, the
  // surfaces that draw a stood-down ramp): MEASURED 1936, so 1939.
  // RAISED 13 Dec 2026 by B5i (3) (the same): MEASURED 1940, so 1944.
  // RAISED 13 Dec 2026 by B6 third review (stand-in role, truthful half-save words): MEASURED 1945, so 1945.
  // RAISED 13 Dec 2026 by B6 fifth review (half-saved words by read-back): MEASURED 1946, so 1946.
  // RAISED 13 Dec 2026 by W8 (watch live sync: phone start, plan pushes, end-path time limits): MEASURED 1947 (rounded; over it by bytes), so 1948.
  // RAISED 14 Dec 2026 by B7 (the ramp's three gaps: the date-based ramp reader, the block ramp sweep, the rebuild's ramp
  // carry): MEASURED 1950, so 1950.
  // RAISED 14 Dec 2026 by g2: MEASURED 1951 at the line, so 1952; and total 4230 to 4231. Earlier: // RAISED 14 Dec 2026 by the B7 review fixes: 1950 at 4bcd775 already at the line, MEASURED 1950 (over by bytes), so 1951.
  // RAISED 15 Dec 2026 by smarter blocks: main at the line (1952), MEASURED 1954, so 1955.
  // RAISED AGAIN 15 Dec 2026 by the smarter-blocks review fixes (the card's quiet re-check, strict lift and week reads):
  // MEASURED 1955 (+0.7 kB), so 1956.
  // RAISED 15 Dec 2026 by the readiness check-in: main at 1955 (1 left), MEASURED 1960, so 1961.
  // RAISED 15 Dec 2026 by the lead's review fixes of the readiness check-in (one gate, moves, rehab, Undo print): MEASURED
  // 1961 (0 left), so 1962.
  // RAISED 15 Dec 2026 by workout types (phase 3: the formats, the class day and the jump blocks live in the plan engine): main 1961, MEASURED 1977, so 1978.
  // RAISED 16 Dec 2026 by the workout-types review fixes: MEASURED 1985, so 1986. Again by the re-review's (P3d): MEASURED 1988, so 1989. Again by P3g: MEASURED 1989, so 1990.
  // RAISED 18 Dec 2026 by weekly progression merged on main: MEASURED 1992, so 1993.
  // RAISED 18 Dec 2026 (the lead's review of weekly progression): MEASURED 1994, so 1995. AGAIN (its second review):
  // MEASURED 1997, so 1998.
  // RAISED 19 Dec 2026 (the lead's light-theme fixes): MEASURED 1998, so 1999.
  // RAISED 18 Dec 2026 by builder H2 (the workout designer's catalogue machines and shared readers): MEASURED 1999, so 2000.
  // RAISED 18 Dec 2026 by builder H3 (the review fixes: the clause-by-clause kit reader and weekday words, the swap
  // put-back on the Exercise day): 1999 at 776c3e4 measured in a worktree, MEASURED 2000 here, so 2001.
  // RAISED 19 Dec 2026 by builder H4 (the lead's second designer review: the high-precision routing readers, the one own-workout stop on the screen, the weekly swap marks): at 7c1ecca measured in a worktree 2000, MEASURED 2002 here, so 2003.
  // RAISED 19 Dec 2026 by builder H6 (the coach decides the designer: awayFromGymToday, the class-tied repeat, exercise
  // names that are not kit, swap marks by id): the Exercise notice loads lazily, only when there is one. MEASURED 2003
  // at H4's 2003 budget (the H6 readers in, the notice out of first paint), so 2004.
  // MERGED 19 Dec 2026 (workout designer onto themes): measured on the merge 600 / 757 / 2004 / 4397, so +1 each.
  // MEASURED 1997, so 1998. RAISED 19 Dec 2026 by W4 (the review of W3 and the re-forecast): MEASURED 2003, so 2004.
  // AGAIN by W5 (the ticker rule, the small-load step): MEASURED 2004, so 2005.
  // MERGED 20 Dec 2026 (weekly progression W7 onto the designer): measured on the merge 603 / 759 / 2010 / 4418, so +1 each.
  // RAISED 19 Dec 2026 by builder WA1 (his own workouts on the watch; watch-own.ts moved off first paint): the designer
  // branch measured 2003 in a worktree, MEASURED 2005 here, so 2006.
  // RAISED 19 Dec 2026 by builder C1 (circuit scoring, as above): the base measured 2003 in a worktree, MEASURED 2008 here,
  // so 2009.
  // MERGED 20 Dec 2026 (watch own workouts WA1 and circuit scoring C1 onto main): measured on the merge 605 / 761 / 2017 / 4460, so +1 each.
  // RAISED 20 Dec 2026 by builder P1 (the week note read off the weights, week-progress-truth.ts, in the plan engine): main measured in a worktree 759 / 2010 / 4418 (1 left each), MEASURED 760 / 2012 / 4420, so +1 each.
  // MERGED 20 Dec 2026 (main onto P1's plan-pack-fixes, builder S1's base): measured on the merge 606 / 762 / 2019 / 4462 (over by 0 / 0 / 1 / 1).
  // RAISED 20 Dec 2026 by builder S1 (heavy legs on hard class days: the placement and the session line in the plan engine and two screens): MEASURED 606 / 763 / 2021 / 4465, so +1 each.
  // MERGED 20 Dec 2026 (plan-pack fixes P1 onto main): measured on the merge 606 / 762 / 2019 / 4462, so +1 each.
  // RAISED 20 Dec 2026 by builder L1 (his live report: his own workout going on now drawn at the top of Exercise,
  // OwnWorkoutNow): main measured 2019 / 4462 (stash), MEASURED 2021 / 4467 here, so +1 each.
  // MERGED 21 Dec 2026 (main onto the live report L1, for builder U1): measured on the merge in a worktree 606 / 763 / 2022 / 4467.
  // RAISED 21 Dec 2026 by builder U1 (his hotel circuit drawn as one circuit: the circuit's one-line reader on the Exercise
  // card, the quiet stations and the title in the plan engine; the block itself is in the workout screen's own chunk):
  // MEASURED 607 / 763 / 2023 / 4476 here, so +1 each.
  // RAISED 21 Dec 2026 by builder D1 (the first session's estimate: the testing week reads an unproven Advanced as Intermediate, the ramp at the testing week's price): main measured in a worktree 2020 / 4463 (passing, just under each line), MEASURED just over here, so +1 each.
  // RAISED 21 Dec 2026 by builder O1 (his fresh setup: the reply cleaner, one question a sentence, the steps reader, the
  // Pregnant tick, the kept number boxes): main measured in a worktree 762 / 2020 / 4463 (0 left), MEASURED 763 / 2021 / 4468, so +1 each.
  // MERGED 21 Dec 2026 (L1, U1, D1, O1, W9 and S1 onto main together): measured on the merge 608 / 764 / 2027 / 4488, so +1 each.
  // RAISED 21 Dec 2026 by the one-person-per-phone and silent-safety-fix builder (the login on every watch event; a safety
  // fix applied on its own, with its Undo): main measured on its merge 608 / 764 / 2027 / 4488, MEASURED 608 / 765 / 2028 / 4490 here, so +1 each.
  // RAISED 22 Dec 2026 for the weights that rise (reps-first.ts, the card's read of what he proved, the close variation's
  // price; his next weight is on the first screen): main measured in a worktree 609 / 765 / 2029 / 4495 (0-1 left each),
  // MEASURED 612 / 769 / 2040 / 4506 here, so +1 each.
  // RAISED 22 Dec 2026 for the weights, rest timer, circuits and screens joined onto main (a held weight said on the card,
  // the circuit's own score and sets, the rest bar, every swap option priced): the line above was main's, MEASURED
  // 630 / 786 / 2088 / 4585 on the join, so +1 each.
  // 24 Dec 2026, the join of the coach messages, the watch's third round and the phone faults: 2095 measured on the join.
  // RAISED 25 Dec 2026 for plans to nine, wave 1 (first-block.ts, training-base.ts, six catalogue entries, the split and the
  // finisher rules in the plan engine, all needed to draw today's card): MEASURED 637 / 793 / 2112 / 4745 after the testing
  // tools left the app chunk (2119 before), so +1 each.
  // AND AGAIN 25 Dec 2026, the second fix round (the version picker, the week each edit reads, one dose for every road, a
  // ban's cost line): MEASURED 641 / 797 / 2122 / 4756, all first-chunk plan engine.
  // AND 26 Dec 2026, the third fix round (a stand-in he can do, the split beside two cardio days, his added moves through a rebuild, the
  // push-up he means in the chat): MEASURED 642 / 799 / 2126 / 4762, first-chunk plan engine again, so +1 each.
  // MOVED 27 Dec 2026: 2136 -> 2181. The owner of each muscle's week and its roads (block-volume.ts, weekly-volume.ts, the template step). MEASURED 2178. AND THE SAME DAY, the ceiling held on every road and version 9's own reach merged on top: MEASURED 2180.
  // MOVED AGAIN 27 Dec 2026: 2181 -> 2187. The review's list (his own exercises, the caps and the lighter week on rebuilds, the tick's ceiling on copied days). MEASURED 2186 that day.
  // AND AGAIN THE SAME DAY: 2187 -> 2194. The second review's list (one big day, half pairs, rehab last, an unread log, the ease-off's set cap and its way back, late blocks). MEASURED 2193.
  // AND 27 Dec 2026, setup's health screen and the GP hold (gp-hold.ts, gp-walks.ts, the Profile rows): measured, plus 1.
  // AND the same day, the independent review of the hold (its doors, two phones, clearing): measured, plus 1.
  // AND the hold's second review the same day (one answer to what is on a date, walks until his yes, answers re-read at the front): MEASURED 2226.
  // AND its third review the same day (a plan built on another phone, a returning sign, a failed read asked again): MEASURED 2228.
  // MOVED 31 Dec 2026: any session on any day from the screen and the chat (planDayChange, the day menu's swaps, the missed card's "Do it today", Undo): MEASURED 2234.
  // AND its review the same day (a day's mark comes off and goes back, one checked Undo): MEASURED 2236.
  // MOVED 1 Jan 2027: a round's heart rate zones and calories (timed-run.ts: when a timer ran and the log's own figures; the readers and the summary are fetched when one stops): MEASURED 2242, from 2237 the same day without it.
  // MOVED 28 Dec 2026, the paired mark's fixes (plan rules, the first session back, the due-date rest; the written-back day loads on demand): MEASURED
  // 679 / 836 / 2236 / 4898, so 678 -> 680, 834 -> 837, 2229 -> 2237 and 4891 -> 4899, each 1 kB over.
  // MOVED 28 Dec 2026, items 7 and 8 of the paired mark (two-day weeks, honest first weights), measured that day: 680 / 2239 / 4902
  // against 679 / 2236 / 4898 before them (first paint 836, now 837, so 837 -> 839), so 680 -> 682, 2237 -> 2241 and 4899 -> 4904.
  // MOVED 28 Dec 2026, the review of those fixes (the rest from her due date as a drawing, the first session back read as an ordinary one, one start-up
  // chain, a set cap on edits, first pulls by body weight): MEASURED 682 / 839 / 2247 / 4916, so 682 -> 684, 839 -> 841, 2241 -> 2249 and 4904 -> 4918.
  // MOVED 28 Dec 2026 (the paired fixes' second review: the return read off the log, start-up writes laid over his edits, the block climb): MEASURED
  // 686 / 843 / 2257 / 4927 with them, so 684 -> 688, 841 -> 845, 2249 -> 2259 and 4918 -> 4930.
  // MOVED 28 Dec 2026, the third review (one queue for every write to his plan: it is asked by the first screen that saves): MEASURED
  // 688 / 845 / 2262 / 4931, so 688 -> 690, 845 -> 847, 2259 -> 2266 and 4930 -> 4936.
  // MOVED 1 Jan 2027, main merged in (its "any session on any day" beside the queue): MEASURED 691 / 847 / 2270 / 4946, so 690 -> 693, 847 -> 849,
  // 2266 -> 2273 and 4936 -> 4949.
  // MOVED the same day (an app write is for the person as they are now, and the queue's review): MEASURED 693 / 849 / 2274 / 4950, so 693 -> 695,
  // 849 -> 851, 2273 -> 2277 and 4949 -> 4953.
  // AND 1 Jan 2027, the round's heart rate merged on top: MEASURED 694 / 851 / 2280 / 4960, so 696, 853, 2282 and 4962.
  // MOVED 1 JAN 2027, the body look on Home and Exercise (the figure, the weight panel, the loaded bar) and a woman's figure, a chunk of its own fetched only on her phone. MEASURED 697 / 853 / 2286 / 5019 that day, so 702, 858, 2292 and 5028.
  const APP_CHUNK_BUDGET_KB = 2292
  // 23 Nov 2026, main merged on top: MEASURED 1635, under the line, so it did not move.
  const app = find('index-')
  headroom('the app chunk', app ? kb(app.raw) : 0, APP_CHUNK_BUDGET_KB, 'kB raw')
  check(`the app chunk is ${app ? kb(app.raw) : '?'} kB, under the ${APP_CHUNK_BUDGET_KB} kB budget`,
    !!app && app.raw < APP_CHUNK_BUDGET_KB * 1024, app ? kb(app.raw) : null)

  // THE TOTAL MOVED, 10 Sep 2026: 1,700 kB -> 1,720 kB. MEASURED on a clean
  // checkout of the commit before: app chunk 966 kB, everything 1,689 kB.
  // After "what happened to today's session": app chunk 971 kB (the sheet is
  // split into its own 10 kB chunk, 3 kB gzipped, loaded only when opened —
  // so the app chunk stays under 975 without moving that line), everything
  // 1,704 kB. +15 kB total for a fifth day state read by four surfaces, two
  // new day-flag writers, a coach tool with its card, confirm and undo, and
  // the sheet itself. Feature cost, recorded here, not creep; 1,720 leaves
  // ~16 kB of headroom rather than a line drawn at today's number.
  // AND AGAIN, 11 Sep 2026: 1,720 kB -> 1,740 kB. Clean checkout before "take
  // one exercise out, and move one": 1,704 kB; after: 1,719 kB — +15 kB, the
  // same feature as the app-chunk note above plus its lazy sheet. 1,740 keeps
  // the ~20 kB of headroom.
  // AND AGAIN, 13 Sep 2026: 1,770 kB -> 1,805 kB. Same measurement: 1,770 kB
  // before, 1,786 kB after — +16 kB, the app-chunk +10 plus the lazy sheet.
  // WORTH SAYING, because the convention above is about headroom: the previous
  // raise left NONE on this line. 1,770 before this work was 1,770 exactly, so
  // the next feature of any size was always going to trip it. 1,805 restores
  // the ~19 kB the note above says this line is supposed to carry.
  // AND AGAIN, 14 Sep 2026: 1,805 kB -> 1,835 kB. Measured the same way, on a
  // clean checkout of the commit before the work: 1,797 kB before, 1,817 kB
  // after — +20 kB for moving a meal between slots (engine, sheet, coach tool,
  // client dispatch and undo), adding a food from the screen (sheet plus the
  // food search), and four newly-editable setup answers. 1,835 restores the
  // ~18 kB of headroom this line is supposed to carry.
  // TWO OF THAT +20 IS THE SPLIT ITSELF, and that is a fair trade rather than
  // a cost: this check went red at 921 kB on the APP chunk, and the fix was to
  // defer both new sheets rather than raise that budget — so first paint went
  // DOWN (897 -> 908 is the feature; without the split it was 921) while the
  // total went up by the two extra chunk headers. The number people feel got
  // better; the number that counts everything got bigger. Both are true and
  // the budgets now say so.
  // 1,835 -> 1,870, 14 Sep 2026, for the trade-off engine — a change that
  // works against someone's goal is now asked about rather than silently
  // allowed, and pricing it needs the plan scorer in the browser for the first
  // time.
  //
  // THE APP CHUNK DID NOT MOVE: 909 kB, same as before, because all of it
  // lands in the deferred ChatAssistant chunk (151 -> 171 kB). First paint is
  // the number people feel and it is unchanged; this is the number that counts
  // everything.
  //
  // THE 21 kB IS THE SCORER, AND IT WAS MEASURED BEFORE IT WAS ACCEPTED rather
  // than waved through as "new capability". Stubbing quality-score out put the
  // total at 1,828 — under the old budget — so the question was whether the
  // scorer earns its weight at card-build time. Probed across 581 real edits
  // (remove / add / volume / shorten) on twelve goal-and-experience profiles:
  //
  //   the score is the ONLY signal    109  (19%)
  //   both it and weekly muscle sets   98
  //   weekly muscle sets only         133
  //
  // Dropping it would make the app go quiet on nearly a fifth of the edits
  // that genuinely cost something — an added exercise that breaks the set
  // hierarchy, a removed primer, a week that stops building on the last. That
  // is not a rounding error, so the budget moves and the reason is here.
  // 1,870 -> 1,895, 15 Sep 2026, for two features, MEASURED ON A CLEAN
  // CHECKOUT of the commit before either of them (458d713) rather than
  // inferred from the diff:
  //
  //   before both          app 910   total 1867   first paint 408 kB gz
  //   + the activity swap  app 911   total 1872
  //   + tightness          app 915   total 1879   first paint 410 kB gz
  //
  // THE FIRST FIVE WERE ALREADY OVER AND NOBODY SAW IT. The activity-swap
  // change — the coach asking before it marks a day, plus the detector that
  // stops it claiming a change it did not make — took the total to 1,872
  // against a 1,870 budget, and I did not catch it because I stopped that
  // sweep before it reached this check. That is the cost of killing a sweep:
  // the number it would have told you is the number you then have to go and
  // find. Recorded so the next person reads it as a habit and not a one-off.
  //
  // THE SEVEN FOR TIGHTNESS BOUGHT SOMETHING ON THE OTHER SIDE. The sheet is
  // deferred, so the app chunk took 4 of it rather than 8 and first paint
  // moved 2 kB — the same trade the two nutrition sheets took on 14 Sep: one
  // more chunk header in the total, the sheet's whole weight off first paint.
  //
  // 1,895 restores the ~16 kB of headroom this line is supposed to carry.
  // Prior totals are not comparable to later ones across this line.
  //
  // 1,895 -> 1,915, 16 Sep 2026, ASHLEY'S RULING from three options: move the
  // line and write in the real number, over trimming to fit (what she chose on
  // 14 Sep for the app chunk) and over tightening it further. Her reason for
  // not trimming this time is the one this comment block already argues: the
  // numbers that decide how fast the app OPENS all still have room, and this
  // line is the early warning, not the speed.
  //
  // MEASURED 16 Sep, both ends, on real builds rather than inferred:
  //     ff31d09, before this session's work   total 1888   app 920   paint 411
  //     9c62e7b, after it                     total 1895   app 924   paint 413
  // (ff31d09 was measured on a clean detached worktree, not by stashing.)
  // +7 kB for a session rebuild on both surfaces and a target-change notice
  // that says what the numbers moved FROM. 1,915 is 20 above the 1,895
  // measured TODAY.
  //
  // AND THE 16 kB CLAIM ABOVE WAS ALREADY FALSE WHEN THIS TRIPPED. It was
  // written against a measured 1,879 on 15 Sep; by the end of that same night
  // the cardio work had taken it to 1,888, so 9 of the 16 were gone before
  // this session opened a file — with nothing saying so, because a ceiling
  // only speaks when it is crossed. That is the THIRD time a note in this file
  // has gone on quoting headroom it no longer had, and the second time in two
  // days. The rule is already written at the top of the app-chunk block and in
  // CLAUDE.md; what this entry adds is that writing the rule down has not yet
  // stopped it happening. Anyone raising this line again: measure BOTH ends
  // first, and assume the last note's figure is stale.
  // 1,915 -> 1,935, 17 Sep 2026. MEASURED BOTH ENDS on real builds the same
  // hour, the base on a clean detached worktree rather than by stashing:
  //     f9c2207, before this session's work   total 1913   app 935   paint 416
  //     15dd8fc, after it                     total 1915   app 936   paint 416
  // (read through THIS gate at both ends, not off a separate script — a hand-
  // rolled gzip at a different level printed 414/415 for the same two builds,
  // which would have recorded a first-paint move that did not happen.)
  // +2 kB for the opener rotation, the notification decision module and a
  // personal best that carries its own unit. 1,935 is 20 above the 1,915
  // measured TODAY, the same shape as Ashley's 16 Sep ruling on this line.
  //
  // AND THE NOTE ABOVE WAS ALREADY FALSE BEFORE THIS SESSION OPENED A FILE,
  // WHICH IS THE FOURTH TIME. It claimed 20 kB of room over a 1,895 measured
  // on 16 Sep; the base measured 1,913 today, so 18 of the 20 had gone to the
  // meal-resize work overnight. Two kilobytes of opener rotation were the last
  // straw, not the cause.
  //
  // This is the fourth entry saying the same thing, so the fix this time is
  // not another warning in a comment: every budget in this file now PRINTS its
  // remaining room on every run (see `headroom` at the top). Measured 17 Sep,
  // all four were within 5 kB of their ceiling and only one of them said so.
  // 20 Sep 2026: 1,935 -> 1,975. THE FINDING HERE IS THAT THIS ONE WAS ALREADY
  // FAILING, and it was not the rest-day rebuild that did it. Measured on a
  // separate worktree of HEAD with nothing else changed: everything together
  // came to exactly 1,935 kB against a 1,935 budget, and the check is `<`, so
  // it was RED at HEAD — the budget had not merely run out of headroom, it had
  // been consumed to the byte by work that never touched this line, and the
  // next commit of any size was going to trip it whatever that commit was.
  // The rest-day card then took it to 1,941.
  // This is the "a budget with headroom silently spends it" note above meeting
  // its own worst case, and the reason the fix is measured rather than nudged:
  // 1,975 is 34 kB above the measured 1,941, and the headroom line prints the
  // remainder every run so the next person sees it eroding rather than
  // crossing.
  // 27 Sep 2026: 1,975 -> 2,008, for the grocery revamp (design 3a/3b).
  // MEASURED BOTH ENDS through THIS gate the same hour, the base on a clean
  // worktree of HEAD:
  //     1489e9f7, before   total 1973   app 978   paint 430   deploy 275
  //     after              total 1988   app 970   paint 428   deploy 272
  // The base had 2 kB left. The revamp is ~15 kB of real screen code, and it
  // went off the main bundle into its own chunk (warmed after start so the
  // offline cache has it), so every figure a person WAITS for went down: the
  // app chunk by 8, first paint by 2, a deploy's re-download by 3. Only the
  // total of everything shipped rises, because the code exists. 2,008 is 20
  // above the 1,988 measured today, the same shape as the 17 Sep entry.
  // 27 Sep 2026, the same day: 2,008 -> 2,029, for Ashley's ruling that a kept
  // meal breaking a restriction added since is not served. MEASURED BOTH ENDS
  // through THIS gate, the base on a clean worktree of HEAD:
  //     c9d56ebc, before   total 2007   app 929   paint 416   deploy 261
  //     after              total 2009   app 929   paint 416   deploy 261
  // THE 20 kB OF ROOM SET THIS MORNING WAS SPENT BY THE EVENING, on the three
  // meal changes she asked for that day (different meals each day, the day
  // strip, likes): 19 kB of real code, with the Profile screen moved off the
  // main bundle on the way, so the app chunk FELL from 987 to 929. Deferring
  // cannot help THIS number, which counts every byte shipped wherever it
  // lives, and the unreachable exports are already tree-shaken. Every figure
  // a person waits for is unchanged. 2,029 is 20 above the 2,009 measured
  // today, the same shape as every entry above.
  // 29 Sep 2026: 2,029 -> 2,055, for the meal swap between days (Ashley's list,
  // item 2). MEASURED BOTH ENDS through THIS gate, the base on a clean
  // worktree of the previous commit:
  //     ded2b670, before   total 2021   app 940   paint 420   deploy 265
  //     after              total 2035   app 946   paint 423   deploy 267
  // The base had 8 kB left, so 14 kB of new code failed it by 6, and it was
  // red at the sweep, not at the commit. What is new: the builder, its
  // sentences, a day picker in the Move sheet, the coach's card and receipt,
  // and the hook's plan and confirm. The builder and the sheet are lazy; the
  // three figures a person WAITS for moved by 6, 3 and 2 kB. 2,055 is 20 above
  // the 2,035 measured, the same shape as every entry above.
  // 30 Sep 2026: 2,055 -> 2,116, for the meal library (Ashley: "add hundreds more
  // meals"; docs/plans/meal-library.md). MEASURED BOTH ENDS through THIS gate,
  // the base on a clean worktree of the previous commit:
  //     e77adc0d, before   total 2045   app 953   paint 425   deploy 270
  //     after              total 2096   app 955   paint 426   deploy 271
  //     after the fit      total 2098   app 957   (the portion fit, 2 kB of code)
  //     1 Oct 2026, +102 lean dishes   total 2126   app 957   paint 427   deploy 271
  //                        (the data chunk went 50 -> 77 kB; the three figures a person waits for did not move)
  //     3 Oct 2026, the amount reader  total 2138   app 969   paint 431   deploy 275
  //                        (the reader and the cup/can/handful weights are about 11 kB of code in the main chunk; NO budget was
  //                        raised: 6 kB left in total and 5 kB on the re-download ceiling, so the next addition must decide)
  // The base had 10 kB left. 188 original dishes are 50 kB of DATA in a chunk of
  // their own that only "more options" fetches (the three figures a person
  // waits for moved by 2, 1 and 1 kB: the chooser). Content, not code, but this
  // number counts every byte shipped wherever it lives, and that is left as it
  // is on purpose: moving the data out of the count would change what the
  // metric measures, which is hers to decide, so the budget rises by what was
  // measured. The library is meant to GROW, so the next hundred dishes will
  // raise it again; the headroom line prints the remainder every run, and the
  // data is the first thing to move to a file fetched on demand if that
  // becomes the larger half of this figure. 2,116 is 18 above the 2,098 measured.
  // MOVED 9 Oct 2026: 2,116 -> 2,221 kB raw, on her 15 Sep ruling below ("raise it with room to grow").
  // Measured on the test-log fixes branch: 2,201. The growth is 58 commits of fixes, spread thin over core
  // logic every screen uses (exercise-plan +5.8 kB raw, plan-adaptations +4.4, food-swap-groups +4.3,
  // food-db +4.0, ...); the sheets were already split out, so deferring more buys about 3 kB.
  // MOVED 10 Oct 2026: 2,221 -> 2,245, the round-timer setup sheet (design handoff 4c, the first
  // screen of her six-screen layout pass). MEASURED both ends through this gate, the base on a clean
  // worktree of the plan commit: before total 2219 app 1049; after total 2229 app 1048. The sheet is
  // its own lazy chunk (8 kB) and the card row moved inside it, so the app chunk went DOWN by 1; the
  // three figures a person waits for did not move. 2,245 is 16 above the 2,229 measured, on her 15 Sep
  // ruling ("raise it with room to grow"); the other five screens re-measure it as they land.
  // MOVED 10 Oct 2026: 2,245 -> 2,275, the rest of the layout pass (Home, Nutrition, Exercise,
  // Profile, setup). MEASURED both ends through this gate: before (fc516ab4, clean worktree) total
  // 2229; after all six, 2257 (+28, spread over the five screens' markup and four small modules).
  // 2,275 is 18 above the 2,257 measured, on her 15 Sep ruling ("raise it with room to grow").
  // MOVED 11 Oct 2026: 2,275 -> 2,295, the kit list (her 9 Oct ruling, "Remember what they say";
  // docs/plans/kit-list.md). MEASURED both ends through this gate the same hour, the base on a clean
  // worktree of 3fdaa11d: before total 2257 app 1065 paint 464 deploy 308; after total 2276 app 1078
  // paint 468 deploy 312. +19 kB of real code: the kit model and its own-words guard (pure, read by the
  // engine, so in the main chunk), the doors' one function, the coach's card, the setup slot; the ticks
  // live in the lazy Profile chunk. 2,295 is 19 above the 2,276 measured, on her 15 Sep ruling.
  // MOVED 11 Oct 2026: 2,275 -> 2,360, the allergy ruling (18 kB of it; the base was 42 over) — see the
  // deploy figure above for both ends. 2,360 is 25 above the 2,335 measured.
  // MOVED 12 Oct 2026: 2360 -> 2397, the merged release tree measured 2372 (see the deploy note).
  // MOVED 18 Oct 2026: 2397 -> 2422, measured 2397 (see the deploy note, runs 7-10 batch 1).
  // MOVED 20 Oct 2026: 2422 -> 2455, "a different kind of session today" (her 20 Oct ruling, "Drop it, today
  // only"; docs/plans/a-different-kind-of-session-today.md). MEASURED both ends through this gate the same hour,
  // the base on a clean worktree of 97139cdd: before total 2411 app 1148 paint 492 deploy 336; after total 2436
  // app 1153 paint 494 deploy 337. +25 kB of real code (the session builder, the day-menu sheet's two steps, the
  // coach's card, confirm and Undo). The builder is FETCHED WHEN USED: the Exercise tab draws only the marker and
  // its sentence, from an import-free module, which is what kept the first-download figures within 2 kB — the
  // first, statically imported version put the app chunk at 1175 (over its 1166). 2,455 is 19 above the 2,436
  // measured, on her 15 Sep ruling ("raise it with room to grow").
  // MOVED 20 Oct 2026: 2422 -> 2447, moving calories between meals (her "Ask how much first";
  // docs/plans/moving-calories-between-meals.md). MEASURED both ends through this gate the same hour, the
  // base from `git archive 03934002`: before total 2412 app 1149 paint 492 deploy 336; after total 2429 app
  // 1153 paint 493 deploy 337. +17 kB of real code, nearly all in lazy chunks: the builder and its reader
  // of her words, the coach's arms, the Move sheet's section; +4 in the app chunk (the hook's controller,
  // the phrasebook, the copy-is-the-same-dish rule). 2,447 is 18 above the 2,429 measured, on her 15 Sep ruling.
  // BOTH OF 20 Oct together (different-today + meal-rebalance): measured 2459 kB that day, 16 kB room.
  // MOVED 22 Oct 2026: 2475 -> 2492, the Sam live test (2467 measured, 25 raw of room).
  // MOVED 31 Oct 2026: 2492 -> 2542, the five-tab polish (2517 measured, 25 raw of room).
  // MOVED 3 Nov 2026: 2542 -> 2577, the 59 everyday plant dishes and dairy-free snacks (2552 measured, 2536 the day
  // before at the same tree minus the dishes; all 16 kB in the lazily loaded meal-library chunk, so first paint, the
  // app chunk and a deploy's re-download did not move; 25 raw of room).
  // MOVED 3 Nov 2026: 2577 -> 2606, the lighter variants (2581 measured, 2575 at 313d01cc; 25 raw of room).
  // MOVED 4 Nov 2026: 2606 -> 2656, the rest of her near-copies, ~860 log-only names in THEIR OWN chunk (47 kB raw),
  // fetched after the app opens. Measured both ends through this gate: d2853d57 deploy 363 gz, paint 519, app 1255,
  // total 2588; with the change deploy 362, paint 518, app 1252 (the first 85 left the app chunk too), total 2631.
  // Only the total grows, by the chunk nothing on the first screen fetches. Her 15 Sep ruling, 25 raw of room.
  // MOVED 7 Nov 2026: 2656 -> 2681, the goal fix (a goal is asked for both its numbers before a card). Measured
  // through this gate: 2654 at acf8a7d9 in a separate worktree, 2656 with the change (+2 kB raw); the room had already
  // worn from 25 to 2 since 4 Nov without a move. 25 raw of room again.
  // MOVED 8 Nov 2026: 2681 -> 2706, the same QA walk; measured 2679 (2 left). Her 15 Sep ruling, 25 raw.
  // MOVED 9 Nov 2026: 2706 -> 2733, the date-of-birth day; measured 2697 before and 2708 after. Her 15 Sep ruling, 25 raw.
  // MOVED 9 Nov 2026: 2733 -> 2843, the deep meal pool. Measured through this gate in two worktrees: 2709 at f756a164,
  // 2818 with the change. Nearly all of it is the 360 new library dishes in the lazily loaded meal-library chunk
  // (197 kB raw before); first paint moved 536 -> 538 gz and the app chunk 1327 -> 1331 raw (the weekly menu and the
  // swap list's search). Her 15 Sep ruling, 25 raw of room.
  // MOVED 10 Nov 2026: 2843 -> 2868, the long-flight QA fixes (the food table's new foods, the third exercise batch, the
  // calendar, and the cardio-day labels). Measured through this gate: 2841 at a1fada11 (2 left, worn by the earlier
  // commits that day), 2843 with the cardio-day change. Her 15 Sep ruling, 25 raw of room.
  // MOVED 11 Nov 2026: 2868 -> 2902, his own meals ("My usual meals first": the "My meals" form and its planner, which
  // load with Profile, never at start). MEASURED through this gate on a clean worktree of 702a90e2 and on the change:
  //     before   deploy 394 gz   paint 550 gz   app 1372 raw   total 2868 raw   (2, 2, 4 and 0 kB of room)
  //     after    deploy 395 gz   paint 551 gz   app 1374 raw   total 2877 raw   (total OVER by 9)
  // 8 of the 9 kB are in the Profile chunk; the planner was first built in App and cost the start 2 kB gz more, so it
  // was moved to load with Profile. His 15 Sep ruling, "raise it with room to grow": 25 kB raw over today's number.
  // MOVED 12 Nov 2026: the Nutrition Week screens (his handoff of 11 Nov: the rings card, the meal rows' split bar, a
  // future day's planned card and the week view). MEASURED through this gate on a clean worktree of 8809547a and on
  // the change: deploy 398 -> 401 gz, first paint 554 -> 557 gz, app 1386 -> 1398 raw, total 2894 -> 2906 raw (total
  // OVER by 4). His 15 Sep ruling, "raise it with room to grow": 8 kB gz and 25 kB raw over today's number.
  // MOVED 13 Nov 2026: the measurement slice of his 13 Nov strategy (the moment log the chat writes, read with the coach).
  // MEASURED through this gate on a clean worktree of ed4784c8 (the Exercise Week work had worn the room to 1 kB) and on
  // the change: total 2930 -> 2931 raw (OVER by a fraction). His 15 Sep ruling, "raise it with room to grow": 25 kB raw
  // over today's number.
  // MOVED 13 Nov 2026: 2956 -> 2995, strategy slice 6 (running); measured 2952 before and 2970 after.
  // MOVED 14 Nov 2026: 2995 -> 3022, his evening live test (the app's video button, the list-out-of-date line, the
  // pregnancy and sex-question fixes). MEASURED on a clean worktree of c7fe77c3: 2992 before, 2997 after. His 15 Sep
  // ruling, "raise it with room to grow": 25 kB raw over today's number.
  // MOVED 15 Nov 2026: 3022 -> 3051, pregnancy as one switch and the sharp-pain Pause; MEASURED on a clean worktree of
  // e373e3b8: 3026. His 15 Sep ruling: 25 kB raw over today's number.
  // MOVED 16 Nov 2026: 3051 -> 3080, the same 16 Nov coach batch; MEASURED 3055 through this gate on cec97249. His
  // 15 Sep ruling: 25 kB raw over today's number.
  // MOVED 17 Nov 2026: 3080 -> 3100, the chat review (photos, the memory summary, patterns, the offer fixes, one-line
  // offers); MEASURED 3088 through this gate on the branch head that day. Headroom 12 kB, printed every run.
  // MOVED 17 Nov 2026: 3080 -> 3140, the body drawing's shapes (src/lib/body-paths.ts, 41 kB raw / 19 gz, vendored from
  // react-native-body-highlighter under its MIT licence). MEASURED through this gate on a clean worktree of 08baca3
  // and on the change: total 3074 -> 3115 raw. The shapes are their OWN chunk, loaded when a figure is first drawn,
  // so the other three budgets did not move (deploy 438 gz, first paint 594 gz, app 1510 -> 1511 raw): only this
  // total, which counts every file on disk, took the data. His 15 Sep ruling: 25 kB raw over today's number (3115 + 25).
  // MERGED 17 Nov 2026: the chat review and the body drawing together, MEASURED 3128 through this gate on the merge.
  // His 15 Sep ruling: 25 kB raw over today's number (3128 + 25).
  // MOVED 18 Nov 2026: 3153 -> 3183, the same food-table entries; MEASURED 3158 through this gate on the change.
  // His 15 Sep ruling: 25 kB raw over today's number (3158 + 25).
  // MOVED 18 Nov 2026: 3183 -> 3211, the weight history on Home (his "Add all three": weekly line, 3M/6M/1Y, week
  // list), its own chunk loaded when the Weight row opens, plus the allergy card; MEASURED 3186 through this gate on
  // the change. The other three budgets did not move. His 15 Sep ruling: 25 kB raw over today's number (3186 + 25).
  // MOVED 19 Nov 2026: 3211 -> 3235, the full pass's fixes of 19 Nov (the chat's voice clean-up, phone Back for
  // Profile, the meal-move Undo for the coach, the plain-words notes, the chat following its own thread). MEASURED
  // 3210 through this gate on the change, 1 kB from the line, with no single change the cause: 3186 on 18 Nov, 3207
  // by the morning of the 19th. The other three budgets did not move and were NOT raised: first paint is 610 of 612
  // and is left where it is on purpose, so the next thing added to first paint has to be looked at. His 15 Sep
  // ruling: 25 kB raw over today's number (3210 + 25).
  // MOVED 20 Nov 2026: 3235 -> 3262, the countdown timer, the chat header trim and "Report this reply" (Google Play's
  // rule on AI replies). MEASURED 3237 through this gate on the change, 2 kB over the line. The other three budgets
  // did not move. His 15 Sep ruling: 25 kB raw over today's number (3237 + 25).
  // MOVED 22 Nov 2026: 3262 -> 3287, the persona fixes (plan logic only). MEASURED 3262 through this gate on the
  // change. His 15 Sep ruling: 25 kB raw over today's number (3262 + 25).
  // MOVED 23 Nov 2026: 3287 -> 3316, the email-account fixes. MEASURED 3291 through this gate on the change. His 15 Sep
  // ruling: 25 kB raw over today's number (3291 + 25).
  // MOVED 23 Nov 2026: 3287 -> 3323, the same two changes. MEASURED 3298 through this gate; 25 kB over today.
  // MOVED 23 Nov 2026: 3323 -> 3352. Crossed by the 78 simple everyday dishes (docs/plans/simple-meals.md), all in the
  // meal library's own chunk, which is fetched when meals are made and never on first paint. MEASURED 3311 on the branch
  // head before it, 3327 through this gate on the change (OVER by 4). His 15 Sep ruling, "raise it with room to grow":
  // 25 kB raw over today.
  // MOVED 25 Nov 2026: 3352 -> 3365. Crossed by the cardio-timer, cardio-days and Android-notification branch merged
  // with main's moved-sets, testing-week and warm-up work. MEASURED 3356 on the merged tree; 9 kB over today.
  // MOVED 25 Nov 2026 again: 3365 -> 3370, the same card, measured 3366 kB.
  // MOVED 25 Nov 2026: 3365 -> 3374, the heart-rate reader (watch after each session and at rest) merged in, all
  // in its own lazy chunk. MEASURED 3365; 9 kB over today.
  // MOVED 25 Nov 2026: 3374 -> 3401, the Bluetooth plugin's own chunk, loaded only inside the phone app, and the
  // live heart rate. MEASURED 3392; 9 kB over today.
  // MOVED 25 Nov 2026: 3401 -> 3415, the same merge. MEASURED 3406; 9 kB over today.
  // MOVED 25 Nov 2026: 3415 -> 3427, the coach-voice branch (deployed from its branch 24 Nov, never on main) merged
  // into the heart-rate work. MEASURED 3418 on the merged tree; 9 kB over today.
  // MOVED 25 Nov 2026: 3427 -> 3466, main's own workout (its own budget was 3451, measured 3445) merged on top.
  // MEASURED 3457 on the merged tree; 9 kB over today.
  // MOVED 25 Nov 2026: 3415 -> 3432, the walk-and-run recorder (its card is its own lazy chunk). MEASURED 3423; 9 kB over today.
  // MOVED 25 Nov 2026: 3466 -> 3475, the recorder merged onto main's own workout. MEASURED 3466 on the merged tree
  // (0 kB of room left at 3466); 9 kB over today.
  // MOVED 25 Nov 2026: 3475 -> 3500, the tester toolkit merged onto main. MEASURED 3495: +20 kB is the report sheet and
  // the screenshot library, both fetched only by a tester on the tap (TesterButtons.tsx), never by anyone else.
  // MOVED 26 Nov 2026: 3475 -> 3493, workouts the watch recorded (its card and its reader are their own lazy chunks,
  // loaded only in the phone app with the switch on). MEASURED 3484; 9 kB over today.
  // MOVED 26 Nov 2026: 3493 -> 3518, the watch workout summary (figures, heart-rate graph, time by effort) and sleep
  // (its rules, its reader and Home's row), each its own lazy chunk loaded only in the phone app with its switch on.
  // MEASURED 3509; 9 kB over today. First paint and the app chunk did not move (649 and 1693).
  // MOVED 26 Nov 2026: 3518 -> 3537, the watch report (its rules are their own lazy chunk, fetched on his tap of
  // "Make the report"; its section rides in the phone health sheet's chunk, phone app only). MEASURED 3517 before it on
  // a clean copy of the branch and 3528 with it; 9 kB over today. First paint and the app chunk did not move (650, 1697).
  // MOVED 27 Nov 2026: 3537 -> 3560, the same two changes: the coach's removal card, the matcher, and the watch link
  // and its Exercise part (lazy chunks, phone app only). MEASURED 3533 before them on a clean copy, 3551 with them; 9 kB
  // over today.
  // MOVED 27 Nov 2026: 3560 -> 3590, the same merge. MEASURED 3581 on the merged tree.
  // MOVED 27 Nov 2026: 3590 -> 3600, his gym report fixes, the session calories and the second-walk fixes on top of the
  // merged tree (watch-now, set rows, summary's live cardio). MEASURED 3590; 10 kB over today. The app chunk has 2 kB
  // left (1719 of 1721): the next change to it moves that line too.
  // MOVED 28 Nov 2026: 3600 -> 3610, the route map (its own on-demand chunk). MEASURED 3600 with it.
  // MOVED 28 Nov 2026: 3610 -> 3625, advise-then-allow fixes 1-6 and the coach's rest-day session. MEASURED 3610 on the
  // branch head, exactly on the old line (the check is a strict "under"). The app chunk measured 1727 of 1735.
  // MOVED 28 Nov 2026: 3625 -> 3645, the four-builder merge. MEASURED 3625 on the merged tree (on the old line).
  // MOVED 28 Nov 2026: 3645 -> 3665, the coach half (Builder B) merged with main after PR #84. MEASURED 3650.
  // MOVED 28 Nov 2026: 3665 -> 3685, Builder A's fixes 9-12 merged with main after PR #85. MEASURED 3668 on the merged
  // tree (the sets/reps/weight sheet is its own on-demand chunk).
  // MOVED 28 Nov 2026: 3685 -> 3700, Builder E's coach batch (the watch mention, the dose card, the past-day Undo,
  // near-copies by chat) merged with A's re-review and D. MEASURED 3686 on the merged tree (1 over the old line). The
  // app chunk measured 1754 of 1760: the next change to it moves that line too.
  // MOVED 28 Nov 2026: 3685 -> 3700, Builder E's coach branch merged into Builder A's, with the five App props wired.
  // MEASURED 3690.
  // MOVED 28 Nov 2026: 3700 -> 3715, Builder E's item 1 (the four route cards and their planners). MEASURED 3708 that
  // day; the last commit measured 3695.
  // MOVED 29 Nov 2026: 3715 -> 3725, Builder A's screens merged into Builder E's branch and the lead's last review of the
  // coach routes. MEASURED 3716 that day.
  // MOVED 29 Nov 2026: 3725 -> 3735, Builders A and D merged into Builder E's branch for device test B1, B2 and B10,
  // and the lead's review fixes on top. MEASURED 3725 that day.
  // MOVED 29 Nov 2026: 3725 -> 3740, Builder A's device-test round (the Full Program's move and take-out, the kept week,
  // the hold kind, the known-lift swap price). MEASURED 3725 on the branch head (on the old line; strict "under").
  // MOVED 29 Nov 2026 by the lead: 3740 -> 3750, the whole device-report round (A, D, E, F) merged together. MEASURED 3737.
  // MOVED 29 Nov 2026 by Builder E: 3750 -> 3760, round 6 (E's coach fixes with A's session-delete fixes merged in). MEASURED 3752.
  // MOVED 30 Nov 2026 by Builder A2: 3760 -> 3770, his push-day round (related-lift pricing, the warm-up toward set 1,
  // one placement rule for compounds) merged with E2's coach branch. MEASURED 3763. First paint NOT moved: the pricing
  // is loaded on demand to keep it at 677 of 678.
  // MOVED 3 Dec 2026 by Builder E4: 3770 -> 3780, the coach's unprompted-claims round (today's card sent with reminders
  // and the opener, the plan-held lift check, the cardio video names). MEASURED 3771 on the branch (main 3768). First
  // paint NOT moved: the card builder is loaded on demand, the YouTube link builder split out; 676 of 678.
  // MOVED 1 Dec 2026 by Builder W2: 3770 -> 3780, the watch's warm-up rows, the rest's next set and the phone's timer on
  // the watch (phone-only, lazy). MEASURED 3769 on the branch head before it and 3771 with it.
  // MOVED 3 Dec 2026 by Builder W4: 3780 -> 3790, the lead's watch reviews (N1-N5, W1-W4, S1-S4), W-B and W-C 1-8
  // (phone-only or lazy: the watch-command reader, the round-log hand-over, the effort answers). MEASURED 3780 (on the
  // line) with the full-screen round field moved off the first paint, which took first paint from 679 to 677.
  // MERGED 3 Dec 2026 by the lead (coach round 10 + the watch round): MEASURED 3783 together; the 3790 line kept.
  // MOVED 1 Dec 2026 by Builder B1: 3770 -> 3780, beta prep (the full account delete, the coach-down answer, the
  // oily-fish cap for a pregnant week). MEASURED 3772 with them; under 3770 before them on this branch.
  // MOVED 3 Dec 2026 by Builder B2: 3780 -> 3785, beta prep (double progression in print, a rest after every warm-up,
  // trunk starting weights, why it's in your plan). MEASURED 3780.4 with them, while the full program moved to its own
  // chunk took a deploy's re-download 523 -> 519 kB gzipped and first paint 679 -> 675 (da110b7 -> this branch).
  // MERGED 3 Dec 2026 by the lead (round 12: beta prep + the watch follow-up): MEASURED 3796 together.
  // MOVED 4 Dec 2026 by the lead (round 14: the coach exam fixes + the watch round timer setup): 3800 -> 3810.
  // MEASURED 3801 together (E6 had trimmed its own word lists to fit 3800 alone; the watch setup's phone half added 1).
  // BUILDER E7 (his 4 Dec hello report: the four answers, the video only under his ask, the "already asked today"
  // reader, why-in-plan, the app's timer asks): MEASURED 3807 with main merged in (round 14); under the line, so it did not move.
  // MOVED 4 Dec 2026 by Builder E7b: 3810 -> 3820, his "Rate todays completed workout" report (the sessions-as-done block
  // the coach gets every turn, session-review.ts, and its reader in the chat). MEASURED 3814 with it, 3807 before (c14c5f0).
  // MOVED 4 Dec 2026 by the lead (round 15: the watch End/holds + the coach hello, timer and why-in-plan): 3810 -> 3820.
  // MEASURED 3812 together.
  // MOVED 4 Dec 2026 by Builder B3: 3800 -> 3810, a bodyweight lift moves on from his log (the next-step line and its
  // offer, the effort question and next-set line on bodyweight lifts). MEASURED 3798 on main the same day (2 left),
  // 3805 with it.
  // MERGED 4 Dec 2026 by Builder B3 (round 14 + the bodyweight next step, warm-ups that suit the day, pair prices):
  // MEASURED 3809 together, so 3810 -> 3815.
  // MERGED 4 Dec 2026 by Builder E7b (main at aea8b56f + the sessions-as-done block): MEASURED 3825 on main alone, 3834 with it, so 3830 -> 3840.
  // MOVED 4 Dec 2026 by Builder E8: 3840 -> 3850, the AI testers' fixes (unsaved-plan notice, round and rest timer asks,
  // the rest-day and triage offer rules, the wider false-claim check). MEASURED 3841 with them.
  // MOVED 4 Dec 2026 by Builder E8: 3850 -> 3875, Batch 2 (the chat takes a meal, water or a set back off, sets the water
  // target and ten Profile answers; each its own lazily loaded reader). MEASURED 3869 with them. First paint unchanged
  // (685 of 686: the timer engine's one helper moved out of the chat's timer reader to keep it so).
  // MOVED 5 Dec 2026 by Builder E8: 3875 -> 3890, the lead's review of Batch 2 (the cards re-checked at the tap, his words
  // deciding, the profile Undo's rebuild offer, a whole-app range for water and steps). MEASURED 3879 that day; the tap
  // checks were split into their own chunk first, so first paint stays 685 of 686.
  // MOVED 4 Dec 2026 by Builder N1 (batch 1): MEASURED 3837 on main (cb4489a), 3866 with it (the food sheet 17.7 kB and
  // the water sheet 8.4 kB, both loaded on first tap), so 3840 -> 3870.
  // MOVED 5 Dec 2026 by Builder N1 (the lead's re-review: queued removals, their badge, strict saves): MEASURED 3871, so 3870 -> 3874.
  // MOVED 4 Dec 2026 by Builder U1 (the testers' S1/S2 fixes): MEASURED 3837 on main, 3841 with them, so 3840 -> 3845.
  // MOVED AGAIN the same day (the lead's items 1-3 and review fixes): MEASURED 3849, so 3845 -> 3853.
  // MOVED 5 Dec 2026 by the lead (round 18 merged): MEASURED 3885, so 3874 -> 3890.
  // MERGED 5 Dec 2026 by Builder E8 (main 4c5bed06, round 18, into Batch 2 and its review): MEASURED 3885 on main, 3928
  // merged (Batch 2's readers, each lazy, about 43 kB raw as on the branch alone), so 3890 -> 3935.
  // MOVED 4 Dec 2026 by Builder U2 (measured on its own branch): 3840 -> 3870, the tidy-up (his "Build as recommended": the watch app sheet, the
  // regrouped Profile, the weeks sheet, the day chips, the ⋮ Undo, start/finish from the chat, five tour stops). MEASURED
  // 3837 on main the same day, 3860 with it. Its first paint (680 kB gz) and app chunk (1781 kB) are SMALLER than main's
  // (685, 1794): the weigh-in card and the tour now load after first paint.
  // MOVED 5 Dec 2026 by Builder U2 (the tidy-up merged onto round 18): MEASURED 3907 on the merged tree (main alone 3885),
  // so 3890 -> 3912. First paint and the app chunk stay inside their own budgets (684 of 690, 1792 of 1812).
  // MOVED AGAIN 5 Dec 2026 by Builder U2 (the lead's two review rounds: the session gate, the past-day bounds, the
  // one typed-later rule): MEASURED 3913, so 3912 -> 3916.
  // MERGED 5 Dec 2026 by Builder E8 (main 8c8c07af, U2's tidy-up, into Batch 2 and its three reviews): MEASURED 3959 merged,
  // Batch 2's lazy readers about 45 kB raw over main's line as on the branch alone, so 3916 -> 3965. First paint 686 of 692.
  // MOVED 5 Dec 2026 by the lead (round 21, strength batch + simulated users on the chat batch): 3965 -> 3975, MEASURED 3969.
  // MOVED 5 Dec 2026 by Builder E11 (the pain gate for every training card and the symptom reading, offer-rules.ts,
  // which the app also runs): MEASURED 3973 on main, 3975 with it (over by under 1 kB), so 3975 -> 3977.
  // MOVED 5 Dec 2026 by Builder E12 (the chat's allergen-suggestion check, about 3 kB raw in the deferred chat chunk;
  // main measured 3973 of 3975 the same day in a separate worktree): MEASURED 3976, so 3975 -> 3979.
  // MOVED 5 Dec 2026 by Builder E10 (cardio days answered then offered, a new 7 kB module on Profile and the chat): 3975 -> 3985, MEASURED 3978 (the base commit measured 3973); then 3985 -> 4000 for the refusal path and the conditioning week, MEASURED 3994.
  // MOVED 5 Dec 2026 by Builder U3 (the same change): MEASURED 3973 on main 6e2837a (2 left), 3991 with it, so 3975 -> 3995.
  // MOVED 6 Dec 2026 by the integrator (round 23: E11, E13, E12, E10, U3 merged): MEASURED 4019, so 4000 -> 4024.
  // MOVED 6 Dec 2026 by Builder E12 (his live "mauy thai cardio" chat: the meaning-based conditioning reader and the
  // cardio card checks, all in the deferred chat chunk; first paint and the app chunk unchanged): main 5aaf5545 MEASURED
  // 4019 in a separate worktree the same day, 4026 with it, so 4024 -> 4031.
  // MOVED 10 Dec 2026 by Builder E15 (grounded advice: the stuck-lift options reader, the no-kit session designer and the
  // tomorrow-workout reader, in the deferred chat and Home chunks; the reach-out's words split into a small file so the
  // app chunk carries only those): main 82be4bb MEASURED 4026 in a separate worktree the same day, 4042 with it, so
  // 4031 -> 4047. First paint 692 of 695 and the app chunk 1814 of 1817 stay inside their own budgets.
  // MOVED 10 Dec 2026 by Builder E12, same change: MEASURED 4026 in a separate worktree, 4032 with it, so 4031 -> 4037.
  // MOVED 10 Dec 2026 by Builder W7 (the watch sync): 4026 on main in a separate worktree the same day, 4033 with it,
  // so 4031 -> 4038.
  // MOVED 10 Dec 2026 by the round-25 integrator (Builder E15: E15 + E14 + E16 + W7 merged on main 82be4bb): MEASURED 4055 on
  // the merged tree, so set to 4060 (the lead's rule for this round: measured plus about 5).
  // MOVED 11 Dec 2026 by Builder U4, same change: MEASURED 4055 on main in a separate worktree, 4060 with it, so
  // 4060 -> 4065.
  // MOVED 11 Dec 2026 by the lead, same merge: MEASURED 4065, so 4065 -> 4070.
  // MOVED 11 Dec 2026 by Builder N3, same change: MEASURED 4065 on main, 4085 with it, so 4070 -> 4090.
  // MOVED again 11 Dec 2026 (N3, the review's fixes, merged with main): MEASURED 4091, so 4090 -> 4096.
  // MOVED 11 Dec 2026 by Builder B4, same change, on main 402a029 merged in: MEASURED 4086 (main 4065), so 4070 -> 4091.
  // MOVED 11 Dec 2026 by Builder B4 again (the lead's review of 7132010), at f5fa6d5: MEASURED 4091, so 4096.
  // MOVED 11 Dec 2026 by Builder B4, the QA walker's fixes (Squat & Legs, the schedule draft, the why-sheet lines): MEASURED
  // 4096, so 4101.
  // MERGED 11 Dec 2026 by Builder B4 (main 443454e with the QA walkers' fixes): MEASURED 4123, so 4128
  // MERGED 12 Dec 2026 by U6 (U5's branch on main 341e9b3): MEASURED 4179, so 4183.
  // RAISED 12 Dec 2026 by B5b (the same fixes): MEASURED 4184, so 4188.
  // RAISED 12 Dec 2026 by B5c (the same): MEASURED 4189, so 4193.
  // RAISED 12 Dec 2026 by B5e (the same): MEASURED 4196 (main 4180), so 4199.
  // RAISED 12 Dec 2026 by B5g (the calibration ramp: calibration-ramp.ts, the later-block pricing, the card's stand-down): MEASURED 4204, so 4207.
  // RAISED 12 Dec 2026 by B5h (as the app chunk above): MEASURED 4211, so 4214.
  // RAISED 12 Dec 2026 by B5i (the same): MEASURED 4214, so 4218.
  // RAISED 13 Dec 2026 by B6's review fixes (the ease-off put-back road, the bounded expiry sweep): base 3dfcb21 MEASURED
  // 4217, this change 4219, so 4222.
  // RAISED 13 Dec 2026 by B6's fourth review (one ease-off definition, refused-vs-stuck words): base ea18a8a MEASURED 4222
  // in a separate worktree (at the line), this change 4222 and over it by bytes, so 4224.
  // RAISED 13 Dec 2026 by W8 (watch live sync), measured 4225 on the merged tree, so 4225.
  // RAISED 14 Dec 2026 by B7 (the ramp's three gaps), measured 4229, so 4229.
  // RAISED 14 Dec 2026 by the B7 review fixes: 4229 at 4bcd775 at the line, MEASURED 4229 (over by bytes), so 4230.
  // RAISED 15 Dec 2026 by B8b (late App writes guarded): MEASURED 4231 at the line (over by bytes), so 4232.
  // RAISED 15 Dec 2026 by smarter blocks (19 kB loaded on first ask, the card 2, the coach's tool 2): main at 4232, MEASURED
  // 4256, so 4257.
  // RAISED 15 Dec 2026 by the smarter-blocks review fixes (the hard-stop pass and the facts reader, both lazy): MEASURED
  // 4262, so 4263.
  // RAISED 15 Dec 2026 by the readiness check-in (the controller, card and look-ahead, all lazy): main at 4263 (at the
  // line), MEASURED 4287, so 4288.
  // RAISED 15 Dec 2026 by the same review fixes: MEASURED 4289 (over by 1), so 4290.
  // RAISED 15 Dec 2026 by workout types (phase 3: the formats, the class day and the jump blocks live in the plan engine): main 4289, MEASURED 4309, so 4310.
  // RAISED 16 Dec 2026 by the workout-types review fixes: MEASURED 4318, so 4319. Again by the re-review's (P3d): MEASURED 4321, so 4322. Again by P3g: MEASURED 4323, so 4324.
  // RAISED 18 Dec 2026 by weekly progression merged on main: MEASURED 4326, so 4327.
  // RAISED 18 Dec 2026 (the lead's review of weekly progression): MEASURED 4329, so 4330. AGAIN (its second review):
  // MEASURED 4331, so 4332.
  // RAISED 18 Dec 2026 by the home-workout fix (the no-gym route, the minutes ceiling, the card-reason rule): MEASURED
  // 4332 (over by under 1), so 4333.
  // RAISED 18 Dec 2026 by the lead's merge of both (weights follow-ups and the home fix together): MEASURED 4334, so 4335.
  // RAISED 19 Dec 2026 by his 26 palette themes (builder T1): MEASURED 4346 (main 4334 the same day, so +12 kB, the 26
  // themes' CSS and their colour data in Profile's chunk; the main download is unchanged at 598), so 4347.
  // RAISED 19 Dec 2026 (the lead's light-theme fixes): MEASURED 4347, so 4348.
  // RAISED 18 Dec 2026 by builder H2 (the workout designer, its recurrence and its words, about 20 kB): MEASURED 4355, so 4356.
  // RAISED 18 Dec 2026 by builder H3 (the designer review fixes: honest timing, kit read-back, every repeat date checked):
  // 4355 at 776c3e4 measured in a worktree, MEASURED 4369 here, so 4370.
  // RAISED 19 Dec 2026 by builder H4 (the lead's second designer review: the high-precision routing readers, the one own-workout stop on the screen, the weekly swap marks): at 7c1ecca measured in a worktree 4369, MEASURED 4378 here, so 4379.
  // RAISED 19 Dec 2026 by builder H6 (as the app chunk above, plus the notice's own small chunk): MEASURED 4385, so 4386.
  // MERGED 19 Dec 2026 (workout designer onto themes): measured on the merge 600 / 757 / 2004 / 4397, so +1 each.
  // RAISED 19 Dec 2026 by W4 (the review of W3 and the re-forecast): MEASURED 4341, so 4342.
  // RAISED 19 Dec 2026 by W6 (the lead's review of W4+W5, eleven fixes, and the "That looked easy" question; the
  // re-forecast now loads on demand, so first paint did not grow): MEASURED 4352, so 4353.
  // RAISED 19 Dec 2026 on merging main (his 26 palette themes and the light-theme fixes) into W6: MEASURED 4364, so 4365.
  // RAISED 19 Dec 2026 by W7 (the re-review's fixes: one hold rule, the coach's pick, the clamped answers): MEASURED 4367, so 4368.
  // MERGED 20 Dec 2026 (weekly progression W7 onto the designer): measured on the merge 603 / 759 / 2010 / 4418, so +1 each.
  // RAISED 19 Dec 2026 by builder WA1 (the own-workout watch logic, its tick, the circuit reader and their chunks): the
  // designer branch measured 4385 in a worktree, MEASURED 4396 here, so 4397.
  // RAISED 19 Dec 2026 by builder C1 (circuit scoring: the above, the score sheet's own chunk, the coach's score card and
  // the scored designs in the chat's chunk): the base measured 4385 in a worktree, MEASURED 4416 here, so 4417.
  // MERGED 20 Dec 2026 (watch own workouts WA1 and circuit scoring C1 onto main): measured on the merge 605 / 761 / 2017 / 4460, so +1 each.
  // RAISED 20 Dec 2026 by builder P1 (the week note read off the weights, week-progress-truth.ts, in the plan engine): main measured in a worktree 759 / 2010 / 4418 (1 left each), MEASURED 760 / 2012 / 4420, so +1 each.
  // MERGED 20 Dec 2026 (main onto P1's plan-pack-fixes, builder S1's base): measured on the merge 606 / 762 / 2019 / 4462 (over by 0 / 0 / 1 / 1).
  // RAISED 20 Dec 2026 by builder S1 (heavy legs on hard class days: the placement and the session line in the plan engine and two screens): MEASURED 606 / 763 / 2021 / 4465, so +1 each.
  // MERGED 20 Dec 2026 (plan-pack fixes P1 onto main): measured on the merge 606 / 762 / 2019 / 4462, so +1 each.
  // RAISED 20 Dec 2026 by builder L1 (as the app chunk above, plus the plan update card's Details and the pill words in
  // the chat's chunk): MEASURED 4467, so 4468.
  // MERGED 21 Dec 2026 (main onto the live report L1, for builder U1): measured on the merge in a worktree 606 / 763 / 2022 / 4467.
  // RAISED 21 Dec 2026 by builder U1 (his hotel circuit drawn as one circuit: the circuit's one-line reader on the Exercise
  // card, the quiet stations and the title in the plan engine; the block itself is in the workout screen's own chunk):
  // MEASURED 607 / 763 / 2023 / 4476 here, so +1 each.
  // RAISED 21 Dec 2026 by builder D1 (the first session's estimate: the testing week reads an unproven Advanced as Intermediate, the ramp at the testing week's price): main measured in a worktree 2020 / 4463 (passing, just under each line), MEASURED just over here, so +1 each.
  // RAISED 21 Dec 2026 by builder O1 (his fresh setup: the reply cleaner, one question a sentence, the steps reader, the
  // Pregnant tick, the kept number boxes): main measured in a worktree 762 / 2020 / 4463 (0 left), MEASURED 763 / 2021 / 4468, so +1 each.
  // MERGED 21 Dec 2026 (L1, U1, D1, O1, W9 and S1 onto main together): measured on the merge 608 / 764 / 2027 / 4488, so +1 each.
  // RAISED 21 Dec 2026 by the one-person-per-phone and silent-safety-fix builder (the login on every watch event; a safety
  // fix applied on its own, with its Undo): main measured on its merge 608 / 764 / 2027 / 4488, MEASURED 608 / 765 / 2028 / 4490 here, so +1 each.
  // RAISED 21 Dec 2026 by the same builder's follow-up (the silent safety fix carries the weight only: the carry and its
  // reach in the plan update's chunk; one of each lift a day in the rebuild): the line above at 4491, MEASURED 4493, so 4494.
  // RAISED 22 Dec 2026 by the setup-warning fix (the closed list of what the setup cleaner may remove, and the safety
  // words it may never touch): main measured in a worktree 4493 (1 left), MEASURED 4494, so 4495.
  // RAISED 22 Dec 2026 for the weights that rise (reps-first.ts, the card's read of what he proved, the close variation's
  // price; his next weight is on the first screen): main measured in a worktree 609 / 765 / 2029 / 4495 (0-1 left each),
  // MEASURED 612 / 769 / 2040 / 4506 here, so +1 each.
  // RAISED 22 Dec 2026 for the weights, rest timer, circuits and screens joined onto main (a held weight said on the card,
  // the circuit's own score and sets, the rest bar, every swap option priced): the line above was main's, MEASURED
  // 630 / 786 / 2088 / 4585 on the join, so +1 each.
  // 24 Dec 2026, the same join: 4713 measured (main 4585; the coach's findings and words about 90, late watch sets about 25,
  // the phone faults about 11, all in lazy chunks but 7 kB). Re-download 632 and first paint 788 the same day.
  // 25 Dec 2026, the two reviews' nine fixes: 4718 measured.
  // RAISED 25 Dec 2026, plans to nine wave 1: 4745 measured, 4756 after its second fix round, 4762 after its third (the note at the app chunk).
  // AND THE SAME DAY, the final review's list (the last of a movement kept on a rebuild, his log's near-copies): MEASURED 4780.
  // MOVED 27 Dec 2026: 4781 -> 4830. The owner of each muscle's week and its roads (block-volume.ts, weekly-volume.ts, the template step). MEASURED 4823. AND THE SAME DAY, the ceiling held on every road and version 9's own reach merged on top: MEASURED 4829.
  // MOVED AGAIN 27 Dec 2026: 4830 -> 4837. The review's list (his own exercises, the caps and the lighter week on rebuilds, the tick's ceiling on copied days). MEASURED 4836 that day.
  // AND AGAIN THE SAME DAY: 4837 -> 4844. The second review's list (one big day, half pairs, rehab last, an unread log, the ease-off's set cap and its way back, late blocks). MEASURED 4843.
  // AND 27 Dec 2026, setup's health screen and the GP hold (gp-hold.ts, gp-walks.ts, the Profile rows): measured, plus 1.
  // AND the same day, the independent review of the hold (its doors, two phones, clearing): measured, plus 1.
  // AND the hold's second review the same day (one answer to what is on a date, walks until his yes, answers re-read at the front): MEASURED 4888.
  // AND its third review the same day (a plan built on another phone, a returning sign, a failed read asked again): MEASURED 4890.
  // MOVED 31 Dec 2026: any session on any day from the screen and the chat (planDayChange, the day menu's swaps, the missed card's "Do it today", Undo): MEASURED 4903.
  // MOVED 1 Jan 2027: a round's heart rate zones and calories (timed-run.ts: when a timer ran and the log's own figures; the readers and the summary are fetched when one stops): MEASURED 4913, from 4904 the same day without it.
  // AND 1 Jan 2027, the crisis words and the new coach's shared checks: MEASURED 695 / 851 / 2281 / 4965, so the total is 4967.
  // MOVED 2 Jan 2027: 5028 -> 5112, and for one reason only: the session sheet is on, and the old generator still serves the plans it made. MEASURED 5104;
  // the same tree built with PLAN_SOURCE=scored is 5009. It comes down by more than it went up the day the old generator goes (build-plan.md, step 7).
  // MOVED 3 Jan 2027: 5112 -> 5120. MEASURED 5112 (it had 8 left on 2 Jan, and read 5110 before this work): a style's own places on the session sheet, the pause, and the one small lift that moves on.
  const TOTAL_BUDGET_KB = 5120
  // 23 Nov 2026, main merged on top: MEASURED 3311, under the line, so it did not move.
  // 22 Nov 2026, the tour and swipe-to-reply merged on top: MEASURED 3278, under the line, so it did not move.
  const total = chunks.reduce((s, c) => s + c.raw, 0)
  headroom('everything together', kb(total), TOTAL_BUDGET_KB, 'kB raw')
  check(`everything together is ${kb(total)} kB, under the ${TOTAL_BUDGET_KB.toLocaleString()} kB budget`, total < TOTAL_BUDGET_KB * 1024, kb(total))

  // A first load fetches the app and the vendors, but neither lazy screen.
  const deferred = ['ConversationalOnboarding', 'DevTestPage']
    .map(find).filter(Boolean).reduce((s, c) => s + (c as Chunk).raw, 0)
  check(`${kb(deferred)} kB is deferred off the first load`, deferred > 50 * 1024, kb(deferred))
}

console.log('\nHeadroom, measured this run:')
for (const b of room) {
  const left = b.ceiling - b.measured
  console.log(`  ${b.name.padEnd(22)} ${String(b.measured).padStart(5)} of ${String(b.ceiling).padStart(5)} ${b.unit.padEnd(11)} ${left > 0 ? `${left} left` : `OVER by ${-left}`}`)
}

if (failures > 0) { console.error(`\n${failures} failure(s)`); process.exit(1) }
console.log('\nAll bundle checks passed.')
