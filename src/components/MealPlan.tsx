import { mealHasOats, OATS_LABEL_LINE } from '@/lib/allergies'
import { useShowNumbers } from '@/lib/show-numbers'
import { TesterReportFlag } from '@/components/TesterButtons'
import { dayLineFor, dayBandFor, isFreestyle, isFreestyleDay, FREESTYLE_WORDS, type FreestyleController } from '@/lib/freestyle'
import { ELSEWHERE_WORDS, elsewhereState, isCookedElsewhere } from '@/lib/meals-elsewhere'
import { useEffect, useRef, useState, Suspense, useMemo, Fragment } from 'react'
import { ExtrasRows, useExtras } from '@/components/nutrition/ExtrasRows'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'
import { lazyWithReload } from '@/lib/chunk-reload'
import type { HeldAround } from '@/lib/meal-generation'
import { Button } from '@/components/ui/button'
import {
  UtensilsCrossed,
  RefreshCw,
  Loader2,
  Check,
  ChevronRight,
  ShieldAlert,
  Plus,
  Heart,
  ChevronDown, X, ArrowLeftRight, ShoppingCart,
} from 'lucide-react'
import { InsightBanner } from '@/components/ui/insight-banner'
import type { FitnessGoal, MacroTargets } from '@/lib/types'
import { undoMealEdit, type MealEditUndo } from '@/lib/pending-action-executor'
import { getTodayLedger, getLedgerSnapshot, subscribeMealStore, logMealEaten, voidMealEvents, loggedEventsBySlot, type MealSlotName, type MealEventRecord } from '@/lib/meal-store'
import { mealSections, mealRowsFor } from '@/lib/meal-sections'
import { checkMealAgainstRestrictions, describeEatenBeforeChange, type MealRestrictionVerdict } from '@/lib/meal-restriction-check'
import { methodToShow, isFamiliarOption, computeSlotBudgets, type PoolOption } from '@/lib/meal-generation'
import { proteinMet } from '@/lib/meal-day-grade'
import { emptyMealLine } from '@/lib/empty-meal'
import type { MethodRules } from '@/lib/meal-method-check'
import { kitchenLine, pieceHint } from '@/lib/portion-scaler'
import { groceryHash } from '@/lib/app-route'
import { MealFoodEditSheet, type MealFoodEditContext } from '@/components/nutrition/MealFoodEditSheet'
// DEFERRED, NOT BUNDLED. Both sheets only exist once somebody taps Move or
// Add food, so paying for them on first paint is paying for a screen most
// opens never reach. Caught by test:bundle going 11 kB over its ceiling the
// day they were added — the honest fix is to defer them, not to raise the
// budget, which is the one thing that check exists to stop.
import type { MealMoveContext, MealMoveUndo } from './nutrition/MealMoveSheet'
import type { MealDayMoveController } from '@/lib/meal-day-move'
import { cookAndKeep, cookKeepWords } from '@/lib/cook-once'
import { isToTaste, lookupIngredient } from '@/lib/food-db'
import { COOK_ONCE, didNotSave, aroundEatenLine, heldAroundLine, swapKnockOnLine } from '@/lib/coach-voice'
import { dayAsShown, eatenMacrosBySlot, aroundEatenKeptKey, readAroundEatenKept } from '@/lib/day-as-shown'
import type { AddGroceryDaysResult } from '@/lib/grocery-store'
import { watchFavouriteNames, markFavourite, unmarkFavourite, favouriteInputFromOption } from '@/lib/favourite-meals'
import { displayTags } from '@/lib/meal-new-from'
import { menuForSlot, menuWeekOf } from '@/lib/meal-menu'
import { cookedHint } from '@/lib/as-weighed'
import { methodSteps } from '@/lib/method-steps'
import { revealBelowTap } from '@/components/nutrition/reveal'
import { TOUR_OPENS, useTourStage } from '@/lib/tour-stage'
import { useBackCloses } from '@/lib/back-closes'
import { MealMacros, KcalSwatch, BandMark } from '@/components/nutrition/NutritionRings'
import { EATING_OUT_SIZES, EATING_OUT_WORDS, eatingOutSizeOf, isEatingOut, type EatingOutController, type EatingOutSize } from '@/lib/eating-out'
const MealMoveSheet = lazyWithReload(() => import('./nutrition/MealMoveSheet').then(m => ({ default: m.MealMoveSheet })))
const MealFoodAddSheet = lazyWithReload(() => import('./nutrition/MealFoodAddSheet').then(m => ({ default: m.MealFoodAddSheet })))

/** Exported so NutritionDisplay's shortfall nudge names slots in the same order this list renders them, rather than keeping a second copy that can drift. */
export const SLOT_ORDER: MealSlotName[] = ['breakfast', 'lunch', 'dinner', 'snack']
export const SLOT_LABEL: Record<MealSlotName, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
}

/**
 * AN UPCOMING DAY, opened from the strip (Ashley, 27 Sep 2026). The same list,
 * with only what makes sense for a day that has not happened: open a meal,
 * swap it for that day, heart it, and put the day on the shopping list.
 * Logging is not offered — nobody has eaten it yet. Editing a meal's foods,
 * moving it between slots, regenerating and finding more are not offered
 * either: each changes the DISH or the pool, and so every day it appears on,
 * and they stay on today's view where they already live.
 */
export interface UpcomingMealDay {
  /** "Monday". */
  dayName: string
  /** Adds this day's meals to the shopping list. Null when it could not start (no targets yet). */
  onAddToGrocery: () => Promise<AddGroceryDaysResult | null>
  /** Takes the day back off — the undo, through the same recompute. */
  onRemoveFromGrocery?: () => Promise<AddGroceryDaysResult | null>
  /** Whether the list already covers this day — read when the day opens, so the button tells the truth before it is tapped. */
  isOnGroceryList: () => Promise<boolean>
  /** On the list, and whether it still matches the day (his live test, 14 Nov 2026). Absent: read as on or off only. */
  listState?: () => Promise<'off' | 'on' | 'stale'>
  /** Re-works the list's days from the meals as they are now. */
  onRefreshGrocery?: () => Promise<boolean>
}

interface MealPlanProps {
  profileId: string | undefined
  /**
   * WHERE THE DAY'S RESTRICTION WARNINGS GO (12 Nov 2026): the top of the page, above the rings card. The Nutrition Week
   * card is tall enough to push them below the fold, and a meal that breaks a food he avoids (or a diet the app cannot
   * honour) must be on screen when he arrives. Absent, they are drawn at the top of the list, as before.
   */
  noticeSlot?: HTMLElement | null
  /** Local-calendar YYYY-MM-DD, dev-clock-aware — same "today" set-log-store/getSessionDateContext use. */
  date: string
  /** Every generated option per slot — what the swap panel offers. */
  pools: Partial<Record<MealSlotName, PoolOption[]>>
  /** Today's assembled pick, one per active slot. */
  chosen: Partial<Record<MealSlotName, PoolOption>>
  /** Sum of the chosen options' macros. */
  totals: MacroTargets
  targets: MacroTargets | null
  /**
   * The goal a change is judged against — JUST the goal, because that is all
   * the trade-off decides anything from. See MealEditContext for why this is
   * not the whole profile.
   */
  fitnessGoal?: FitnessGoal
  isGenerating: boolean
  /**
   * Set when a (re)generate call failed or came back empty for one or more
   * slots. USUALLY the existing plan is left in place when this fires — but
   * not on the first background build after onboarding, where there is no
   * existing plan to preserve. That path writes its own copy accordingly;
   * don't assume the "your plan is unchanged" framing here.
   */
  regenerateError?: string | null
  onDismissRegenerateError?: () => void
  /**
   * Surfacing round — a value in dietary_preferences the app can't enforce.
   * Deliberately separate from regenerateError: not dismissable (the cause
   * doesn't go away until it's fixed), and routes to Profile instead of
   * offering a retry, since every retry fails identically for as long as
   * this is set.
   */
  unrecognisedDietaryRestrictions?: string[] | null
  onFixDietaryRestrictions?: () => void
  /** Opens Profile at "My meals": the swap list's "Add a meal you already eat". Absent: the link is not drawn. */
  onOpenMyMeals?: () => void
  /**
   * The CURRENT restrictions, re-checked against every meal shown (audit
   * §2.1). Enforcement used to run only when a meal was created, so a
   * restriction turned on afterwards changed nothing and the food stayed on
   * screen unflagged, permanently.
   */
  dietaryPreferences?: string[]
  avoidFoods?: string[]
  mealsPerDay?: number
  /** Breakfast skipped: a two-meal day is lunch and dinner (skipsBreakfast). */
  skipBreakfast: boolean | undefined
  includeSnacks?: boolean
  /**
   * Makes a verified option the slot's meal and says whether it landed. The
   * per-ingredient edits below need the boolean: they roll their own pool
   * write back when the pick fails, rather than leaving a meal in the plan
   * that nothing on screen claims to have added. Absent, the row menu simply
   * doesn't render — a control that cannot finish its job is worse than no
   * control.
   */
  onMealPickApplied?: (slot: MealSlotName, chosenName: string) => Promise<boolean>
  onSwapSlot: (slot: MealSlotName, chooseName: string) => Promise<boolean>
  /** Puts the last swap of a meal back as it was: its earlier pick, or no pick at all. */
  onUndoSwap?: (slot: MealSlotName) => Promise<boolean>
  onRegenerateSlot: (slot: MealSlotName) => Promise<void>
  /**
   * ONE NEW DISH FOR TODAY'S MEAL (his ruling 10 Nov 2026, "Only that meal"): made and stored, then the row swaps to it
   * through the swap's own road. Absent, a row's Regenerate rebuilds the meal's whole list, as it did.
   */
  onMakeOneNew?: (slot: MealSlotName) => Promise<{ option: PoolOption } | { error: string }>
  onFindMoreOptions?: (slot: MealSlotName) => Promise<{ added: string[]; error?: string }>
  onRegenerateAll: () => Promise<void>
  /** Set when this list is an upcoming day from the strip rather than today. See UpcomingMealDay. */
  upcoming?: UpcomingMealDay
  /**
   * Swapping a meal with another day's (Ashley, 29 Sep 2026). From App, and
   * the same controller the coach's card uses. Absent, Move offers only the
   * meal slots.
   */
  dayMove?: MealDayMoveController
  /**
   * EATING OUT (his 12 Nov 2026 ruling, "Ask: light/normal/big"): mark this day's meal as out, at a size he chooses, or
   * put it back. From App, the same controller the coach's card uses. Absent, no meal offers it.
   */
  eatingOut?: EatingOutController
  /** Freestyle a day, or put it back on the plan (slice 4a). */
  freestyle?: FreestyleController
  /**
   * What a swap did to this day's other meals (runs 3-4, M34; her "Resize,
   * else leave"), and the Undo that keeps them at their planned sizes.
   */
  heldAround?: HeldAround
  /** The offer to resize the saved meals is on this screen. */
  resizeOffered?: boolean
  onKeepHeldSizes?: (date: string, keep: boolean) => void
  /**
   * "Regenerate all" is running (useMealPlanActions). It takes about twenty
   * seconds, and until 9 Oct 2026 the only sign was a 12px spinner inside the
   * link while the old meals sat there, tappable. While this is true the list
   * says what is happening and the meals underneath are dimmed and cannot be
   * tapped. Distinct from `isGenerating`, which is also true while ONE meal is
   * being regenerated and must not grey out the other three.
   */
  regeneratingAll?: boolean
}

/**
 * Turn 7 ("Meals — same structure as the workout day", Density Pass) —
 * applies turn 5's exercise-day system here: no per-meal cards, slot names
 * as section labels, one hero number (today's planned calories), macros as
 * a quiet tabular-mono row, and the per-meal chrome (badges, macro grids,
 * "view ingredients" toggle) cut. Swap and ingredients only render on the
 * one meal the user has open — everything else is a single collapsed line,
 * mirroring ExerciseRow's collapsed/expanded contract.
 */
/** What "Regenerate all" replaces and keeps, said before it runs (meal-generation.ts survivesRegeneration). */
export const REGENERATE_ALL_QUESTION = "Make new meals for every day? The app's own meals are replaced. Meals you hearted or asked for stay, and so do your meals out and what you've logged. Your shopping list stays as it is until you rebuild it."

export function MealPlan({
  fitnessGoal,
  profileId, noticeSlot, date, pools, chosen, totals, targets, isGenerating, regenerateError, onDismissRegenerateError,
  unrecognisedDietaryRestrictions, onFixDietaryRestrictions, onOpenMyMeals, dietaryPreferences = [], avoidFoods = [],
  mealsPerDay, includeSnacks, skipBreakfast, onMealPickApplied,
  onSwapSlot, onUndoSwap, onRegenerateSlot, onMakeOneNew, onFindMoreOptions, onRegenerateAll, upcoming, dayMove, regeneratingAll = false,
  heldAround, resizeOffered = false, onKeepHeldSizes, eatingOut, freestyle,
}: MealPlanProps) {
  // "REGENERATE ALL" ASKS FIRST (15 Nov 2026, the coeliac nurse's test): one tap replaced every meal the app had made,
  // for every day, with no word. It now says what goes and what stays, and only "Make new meals" runs it.
  const [confirmRegenerateAll, setConfirmRegenerateAll] = useState(false)
  // A slot generation requested and asked for (present as a key in `pools`,
  // per generateMealPools always seeding every active slot to []) but came
  // back with zero options must render honestly, never disappear — silently
  // dropping it lets the day's totals quietly absorb its calories elsewhere.
  // AND A MEAL HE CHOSE THAT NEVER SAVED A DISH (15 Nov 2026, the coeliac nurse): the build left lunch and dinner with
  // no rows at all, so no key, and the screen drew nothing. The meals he chose come from his own shape.
  const expectedSlots = mealsPerDay != null && targets ? (Object.keys(computeSlotBudgets(targets, mealsPerDay, includeSnacks, skipBreakfast)) as MealSlotName[]) : []
  /**
   * Audit §2.1, second half — the OFFER. A restriction turned on after these
   * meals were generated invalidates some of them, and the app knew and said
   * nothing. It says so now and offers to redo them.
   *
   * Never automatic, on the same reasoning as the weight-basis offer: a
   * silent rebuild throws away a plan someone may be four days into and may
   * already have shopped for. Ashley's ruling there was "ask rather than
   * rebuild silently", and this is the same situation.
   */
  const restrictionBySlot: Partial<Record<MealSlotName, MealRestrictionVerdict>> = {}
  for (const slot of SLOT_ORDER) {
    const option = chosen[slot]
    if (option) restrictionBySlot[slot] = checkMealAgainstRestrictions(option.name, option.ingredients, dietaryPreferences, avoidFoods)
  }
  // OATS ON A GLUTEN-FREE DIET ARE SAID, NEVER SILENT (the testers' report, 4 Dec 2026, S2 #18; allergies.ts): the
  // allergy card's own line, under the meals, when the day's meals hold oats. "No oats" on the card keeps them out.
  const oatsLine = dietaryPreferences.includes('gluten-free') && !dietaryPreferences.includes('oat-free')
    && SLOT_ORDER.some(slot => { const o = chosen[slot]; return !!o && mealHasOats(o.ingredients.map(i => i.name)) })
  // FAVOURITES LIVE ON THE PARENT so every row shows the same answer and one
  // read serves the whole card. The set is the NAMES, because that is how the
  // favourites table, the meal picks and the pool all identify a meal.
  const [favouriteNames, setFavouriteNames] = useState<Set<string>>(new Set())
  useEffect(() => {
    if (!profileId) { setFavouriteNames(new Set()); return }
    // A heart set on Profile, or on another day of the strip, shows here too.
    return watchFavouriteNames(profileId, setFavouriteNames)
  }, [profileId])

  const toggleFavourite = async (option: PoolOption, next: boolean): Promise<boolean | null> => {
    if (!profileId) return null
    const ok = next
      ? await markFavourite(profileId, favouriteInputFromOption(option))
      : await unmarkFavourite(profileId, option.name)
    // A FAILED WRITE LEAVES THE HEART WHERE IT WAS. The module has already
    // logged why; moving the heart anyway would be the app claiming a write it
    // did not make, which is the one thing every other control here refuses.
    if (!ok) return null
    setFavouriteNames(prev => {
      const copy = new Set(prev)
      if (next) copy.add(option.name)
      else copy.delete(option.name)
      return copy
    })
    return next
  }

  const [expandedSlot, setExpandedSlot] = useState<MealSlotName | null>(null)
  const tourStage = useTourStage()

  // Which meals are already logged eaten today, keyed by slot — reuses
  // getTodayLedger's own local-first merge (server rows + pending queue) so
  // a just-tapped "Log this meal" reflects instantly, matching every other
  // confirm-action in this app. targets is only needed for getTodayLedger's
  // remaining-calc, which this screen doesn't use — totals (always present)
  // is a safe stand-in when targets hasn't loaded yet.
  //
  // EVERY event for a slot, not the last one. This used to be a single
  // record per slot built with `next[e.slot] = e`, which meant a slot logged
  // twice showed one entry and hid the other — while the ledger's `eaten`
  // sum, and so the totals ring above, counted both. The undo beside it could
  // only void the copy it could see. loggedEventsBySlot owns the grouping now
  // and keeps all of them; see its comment.
  const [loggedBySlot, setLoggedBySlot] = useState<Partial<Record<MealSlotName, MealEventRecord[]>>>({})
  const extras = useExtras(profileId, date)
  // THE MEALS DRAWN, and the ones drawn as empty: the meals the profile serves (meal-sections.ts, mealRowsFor).
  const { listed: activeSlots, empty: emptySlots } = mealRowsFor({
    order: SLOT_ORDER, pools, serves: expectedSlots, snacksUnset: includeSnacks == null,
    logged: s => (loggedBySlot[s] ?? []).length > 0,
  })
  // RETURNS ITS PROMISE, and that is a fix rather than tidiness. The log
  // button's busy flag cleared as soon as logMealEaten had queued, while this
  // refresh was still in flight — so for the length of one ledger round-trip
  // the button was live again and still reading "Log this meal". A second tap
  // in that window wrote a second event, which is how a slot came to hold two
  // in the first place. Awaiting it means the button is not tappable again
  // until the screen reflects the first tap.
  const reloadLogged = (): Promise<void> => {
    if (!profileId || !date) return Promise.resolve()
    // THE ROW FLIPS BEFORE THE NETWORK ANSWERS. This used to be the awaited
    // read alone, and the await starts with a request — so on a slow
    // connection the meal was already logged locally while its row still
    // said "Log this meal" and the totals above still read the old number
    // (Ashley, 8 Sep 2026). getLedgerSnapshot is the same grouping over what
    // the store already holds, no request; the read below still follows and
    // remains the authority, and the caller still awaits it, which is what
    // keeps the button from being tappable twice.
    const snap = getLedgerSnapshot(profileId, date)
    if (snap) setLoggedBySlot(loggedEventsBySlot(snap.events))
    return getTodayLedger(profileId, date, targets ?? totals)
      .then(ledger => { setLoggedBySlot(loggedEventsBySlot(ledger.events)) })
      .catch(console.error)
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void reloadLogged() }, [profileId, date])
  // A LOG WRITTEN FROM ANYWHERE ELSE MOVES THE ROWS TOO (9 Nov 2026, QA round 3): correcting a meal already eaten
  // swaps its eaten entry from inside the edit (eaten-correction.ts), and the coach can do it from the chat, so the
  // header's eaten total moved while the row went on showing the old meal's numbers. The store's own snapshot, no request.
  useEffect(() => {
    if (!profileId || !date) return
    return subscribeMealStore(() => {
      const snap = getLedgerSnapshot(profileId, date)
      if (snap) setLoggedBySlot(loggedEventsBySlot(snap.events))
    })
  }, [profileId, date])

  // TODAY AS THE SCREEN SHOWS IT (runs 3-4, H24): one calculation feeds the
  // header and every row, so they cannot disagree, and the un-eaten meals fit
  // around what was eaten within about 25% (Ashley's ruling A, 10 Oct 2026).
  // Undo keeps today's plan as planned; it is remembered for this date only.
  const keptKey = aroundEatenKeptKey(profileId, date)
  const [keepAsPlanned, setKeepAsPlanned] = useState<boolean>(() => readAroundEatenKept(keptKey))
  useEffect(() => { setKeepAsPlanned(readAroundEatenKept(keptKey)) }, [keptKey])
  const setKept = (next: boolean) => {
    setKeepAsPlanned(next)
    try { if (keptKey) { if (next) localStorage.setItem(keptKey, '1'); else localStorage.removeItem(keptKey) } } catch { /* the choice still holds for this visit */ }
  }
  const shown = dayAsShown({
    slots: SLOT_ORDER.filter(s => (pools[s]?.length ?? 0) > 0),
    chosen,
    eatenBySlot: eatenMacrosBySlot(loggedBySlot),
    targets: targets ?? null,
    keepAsPlanned,
  })
  const shownOption = (slot: MealSlotName): PoolOption | null => shown.slots.find(r => r.slot === slot)?.option ?? chosen[slot] ?? null
  const aroundLine = aroundEatenLine(shown.aroundEaten)
  const heldLine = heldAround ? heldAroundLine(heldAround) : null
  // EATING OUT's line and its Undo (his 8 Nov "Undo line" shape): what was marked, and the dish to put back.
  const [freeBusy, setFreeBusy] = useState(false)
  const [freeLine, setFreeLine] = useState<string | null>(null)
  const [outLine, setOutLine] = useState<{ slot: MealSlotName; text: string; undo: { previous: string | null } | null } | null>(null)
  const [outBusy, setOutBusy] = useState(false)
  const dayWord = upcoming ? `${upcoming.dayName}'s` : "Today's"
  /** Marks a meal out; null when it landed, else the reason in his words. */
  // A SIZE CHANGED ON A MEAL ALREADY OUT gets no Undo: the old size is one tap away on the row, and an Undo there would
  // take the meal off eating out altogether, which is more than he did.
  const markOut = eatingOut ? async (slot: MealSlotName, size: EatingOutSize, resized = false): Promise<string | null> => {
    const r = await eatingOut.mark(date, slot, size)
    if (!r.ok) return r.reason
    setOutLine({ slot, text: [EATING_OUT_WORDS.marked(slot, dayWord, size), ...r.elsewhere].join(' '), undo: resized ? null : { previous: r.previous } })
    return null
  } : undefined
  const clearOut = eatingOut ? async (slot: MealSlotName, restore: string | null): Promise<boolean> => {
    const ok = await eatingOut.clear(date, slot, restore)
    setOutLine(ok ? { slot, text: EATING_OUT_WORDS.cleared(slot, dayWord), undo: null } : { slot, text: EATING_OUT_WORDS.notSaved, undo: null })
    return ok
  } : undefined

  // A MEAL ALREADY EATEN IS NOT A WARNING — roadmap item 9. The banner tells
  // you which of today's meals to swap or regenerate; a meal you have already
  // eaten cannot be either, so listing it there asks for something impossible
  // and reads as a telling-off. It still gets a line, quietly, on its own row
  // (describeEatenBeforeChange). Declared here rather than beside
  // restrictionBySlot above because it needs loggedBySlot, which the state
  // hook below it owns.
  // TWO WAYS A SLOT CAN NO LONGER FIT: the meal on it clashes, or (since
  // 27 Sep 2026, when a clashing kept meal stopped being served) EVERY saved
  // option clashes, so nothing is left to serve. The second used to be the
  // first; without this it would be a slot that silently went empty.
  const blockedSlots = SLOT_ORDER.filter(s => (loggedBySlot[s]?.length ?? 0) === 0 && (
    (restrictionBySlot[s] && !restrictionBySlot[s]!.ok)
    || (!chosen[s] && (pools[s]?.length ?? 0) > 0 && pools[s]!.every(o => o.breaksRestriction))
  ))

  /**
   * Undo tapped, and the meal stayed logged. Local to this screen because it
   * is about one tap, clears on the next attempt, and needs no plumbing
   * through App — the same reasoning the steps row's own entryError uses.
   */
  const [unlogError, setUnlogError] = useState<string | null>(null)

  const errorBanner = regenerateError && (
    <InsightBanner tone="warning" className="items-start justify-between">
      <span>{regenerateError}</span>
      {onDismissRegenerateError && (
        <button type="button" onClick={onDismissRegenerateError} className="shrink-0 text-xs font-semibold underline">
          Dismiss
        </button>
      )}
    </InsightBanner>
  )

  // Surfacing round — takes priority over errorBanner (App.tsx's handlers
  // return before setting regenerateError once this fires, so in practice
  // they don't overlap). No dismiss action: the cause doesn't go away until
  // Profile is actually fixed, so a dismiss button would just teach the user
  // to hide a problem that's still there next time they regenerate.
  /** A restriction warning at the top of the page when there is a place for it there (noticeSlot). */
  const atTop = (node: ReactNode) => (noticeSlot ? createPortal(node, noticeSlot) : node)
  const unrecognisedBanner = unrecognisedDietaryRestrictions && unrecognisedDietaryRestrictions.length > 0 && (
    <InsightBanner tone="warning" className="items-start justify-between">
      <span>
        {unrecognisedDietaryRestrictions.map(v => `"${v}"`).join(' and ')}{' '}
        {unrecognisedDietaryRestrictions.length === 1 ? "isn't a restriction" : "aren't restrictions"} this app can enforce, so it can't generate any meals right now.
        {' '}Remove {unrecognisedDietaryRestrictions.length === 1 ? 'it' : 'them'}, or pick one from the list in Profile.
      </span>
      {onFixDietaryRestrictions && (
        <button type="button" onClick={onFixDietaryRestrictions} className="shrink-0 text-xs font-semibold underline">
          Open Profile
        </button>
      )}
    </InsightBanner>
  )

  // NOTHING TO SHOW YET — two different situations, and telling them apart is
  // the difference between a screen that is working and one that looks broken.
  //
  // Since 6 Sep 2026 onboarding hands the app over BEFORE the meals are built
  // and finishes them in the background, so this branch is now the normal
  // first thing a new user sees on this tab. The old copy is wrong twice over
  // for them: they have just completed onboarding, and "Generate meals" would
  // fire a second concurrent build of the one already running.
  //
  // IT IS KEYED ON `isGenerating`, NOT ON "was this the first build". It was
  // the narrower thing for one day and that was a mistake with a witness:
  // Ashley pressed Generate meals on 7 Sep, generation ran for 34 seconds and
  // wrote thirteen meals — and for all 34 of those seconds this heading still
  // read "No meal plan generated yet" above a button wearing a small spinner,
  // because a user-pressed build was not "the first build". She reported the
  // button as dead. Any build with nothing yet to show says so.
  //
  // `data-tour="meals"` is on this branch as well as the populated one below,
  // and both tags stay in THIS file — the tour gate requires a key to be
  // tagged in exactly one file, and it is the tour's only anchor for its meals
  // stop. Without it here, that stop dims the whole screen and points at
  // nothing whenever the meals are not ready.
  if (activeSlots.length === 0 && emptySlots.length === 0) {
    return (
      <div data-tour="meals" className="flex flex-col items-center justify-center gap-3 py-16">
        {unrecognisedBanner ? atTop(unrecognisedBanner) : errorBanner}
        {isGenerating ? (
          <>
            <Loader2 className="size-8 animate-spin text-primary-text" />
            <p className="text-sm text-muted-foreground">Building your meals…</p>
            <p className="text-xs text-muted-foreground/70">They arrive one meal at a time — this takes up to a minute.</p>
          </>
        ) : (
          <>
            <UtensilsCrossed className="size-8 text-muted-foreground/50" />
            <p className="text-sm text-muted-foreground">No meal plan generated yet.</p>
            {/* NO TARGETS, NO MEALS, AND IT SAYS WHY (his Margaret test, 14 Nov 2026): she declined her weight, setup
                rightly built no meals, and this read "Complete onboarding" to someone who just had. Meals are sized to
                the targets, so with none there is nothing to generate: the note above names what to add. */}
            {targets === null && !unrecognisedBanner ? (
              <p className="text-xs text-muted-foreground/70" data-testid="meals-need-targets">Your meals are sized to your food targets, so they're built once those are in. The note above says what to add.</p>
            ) : unrecognisedBanner ? (
              <p className="text-xs text-muted-foreground/70">Fix the restriction above, then generate.</p>
            ) : (
              <p className="text-xs text-muted-foreground/70">Tap below to make your meals.</p>
            )}
            {!unrecognisedBanner && targets !== null && (
              <Button size="sm" onClick={onRegenerateAll} disabled={isGenerating} className="mt-2">
                {isGenerating ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : <RefreshCw className="size-3.5 mr-1.5" />}
                Generate meals
              </Button>
            )}
          </>
        )}
      </div>
    )
  }

  // The same two lists the display-time restriction re-check reads (restrictionBySlot above).
  const methodRules: MethodRules = { dietaryPreferences, avoidFoods }
  // THE TOUR'S MEAL STOP OPENS THE FIRST PLAN MEAL (22 Nov 2026, tour-stage.ts): the sheet it describes is the real one.
  const tourSlot = tourStage === TOUR_OPENS.mealSheet
    ? activeSlots.find(sl => !!shownOption(sl) && !isCookedElsewhere(shownOption(sl))) ?? null
    : null
  const rowFor = (slot: MealSlotName, variant: 'upnext' | 'later' | 'eaten') => isCookedElsewhere(shownOption(slot)) ? (
    // A MEAL COOKED FOR HIM ELSEWHERE (11 Nov 2026) is its own row: it stays in the day and is counted, and has none
    // of a plan dish's controls (no recipe, no foods to edit, no heart, no move), because none of them is true of it.
    <ElsewhereMealRow
      key={slot}
      slot={slot}
      variant={variant}
      option={shownOption(slot)!}
      upcoming={!!upcoming}
      expanded={expandedSlot === slot}
      onToggle={() => setExpandedSlot(prev => (prev === slot ? null : slot))}
      loggedEvents={loggedBySlot[slot] ?? []}
      hasOwnMeals={(pools[slot] ?? []).some(o => !o.breaksRestriction && !isCookedElsewhere(o))}
      listOwnMeals={() => (pools[slot] ?? []).filter(o => !o.breaksRestriction && !isCookedElsewhere(o)
        && checkMealAgainstRestrictions(o.name, o.ingredients, dietaryPreferences, avoidFoods).ok).slice(0, 6)}
      onCookMyOwn={name => onSwapSlot(slot, name)}
      eatingOut={markOut && clearOut && isEatingOut(shownOption(slot)) ? {
        size: eatingOutSizeOf(shownOption(slot)),
        resize: size => markOut(slot, size, true),
        notOut: () => clearOut(slot, null),
      } : undefined}
      onLog={async option => {
        // Said, never a tick that quietly reverts (the lead's review, 29 Nov 2026): the row shows this.
        if (!profileId) throw new Error("Your profile hasn't loaded yet, so it wasn't logged. Try again in a moment.")
        logMealEaten(profileId, date, slot, option.name, {
          kcal: option.macros.calories, protein: option.macros.protein, carbs: option.macros.carbs, fat: option.macros.fat,
        })
        await reloadLogged()
      }}
      onUnlog={async clientIds => {
        const removed = await voidMealEvents(clientIds)
        await reloadLogged()
        setUnlogError(removed ? null : "That meal is still logged — we couldn't reach the server. Try again in a moment.")
        return removed
      }}
    />
  ) : (
    <MealSlotRow
            key={slot}
            variant={variant}
            profileId={profileId}
            isFavourite={favouriteNames.has((chosen[slot] ?? { name: '' }).name)}
            onToggleFavourite={toggleFavourite}
            slot={slot}
            isFirst={false}
            option={shownOption(slot)}
            sizedUsual={sizedUsualLine(shownOption(slot), pools[slot] ?? [])}
            methodRules={methodRules}
            alternatives={pools[slot] ?? []}
            expanded={expandedSlot === slot || tourSlot === slot}
            onToggle={() => setExpandedSlot(prev => (prev === slot ? null : slot))}
            onSwap={onSwapSlot}
            onUndoSwap={onUndoSwap}
            onMealPickApplied={upcoming ? undefined : onMealPickApplied}
            upcoming={!!upcoming}
            editContextFor={o => (profileId && targets && onMealPickApplied && !upcoming)
              ? {
                  profileId, date, slot, targets, fitnessGoal,
                  mealsPerDay, includeSnacks, skipBreakfast,
                  dietaryPreferences: dietaryPreferences ?? [],
                  dislikedFoods: avoidFoods ?? [],
                  meal: { name: o.name, ingredients: o.ingredients.map(formatIngredient), macros: o.macros },
                  // WHAT SHE IS ALREADY BEING SERVED, across every slot, so a
                  // removal's swaps lead with foods from her own plan.
                  pantryFoods: SLOT_ORDER.flatMap(sl => (chosen[sl]?.ingredients ?? []).map(formatIngredient)),
                  // THE DAY AS IT STANDS. `totals` is already the sum of the
                  // chosen options' macros — the number this screen renders at
                  // the top — so the sheet judges against exactly what she is
                  // looking at. Recomputing it here would be a second view of
                  // one number, free to drift.
                  dayTotals: totals,
                  // ALREADY EATEN: an edit now keeps the day's other dishes (Ashley, 2 Nov 2026, "Same dishes").
                  afterEating: (loggedBySlot[slot]?.length ?? 0) > 0,
                }
              : null}
            moveContext={(profileId && targets && onMealPickApplied && !upcoming)
              ? {
                  profileId, date, fromSlot: slot, targets,
                  mealsPerDay, includeSnacks, skipBreakfast,
                  dietaryPreferences: dietaryPreferences ?? [],
                  dislikedFoods: avoidFoods ?? [],
                  // EVERY SLOT'S MEAL, because the destination's is what comes
                  // back the other way — Ashley's ruling that they swap places
                  // rather than one of them vanishing.
                  mealsBySlot: Object.fromEntries(SLOT_ORDER
                    // A meal cooked for him elsewhere is no destination: there is no dish of his there to trade places with.
                    .filter(sl => chosen[sl] && !isCookedElsewhere(chosen[sl]))
                    .map(sl => [sl, {
                      name: chosen[sl]!.name,
                      ingredients: chosen[sl]!.ingredients.map(formatIngredient),
                      macros: chosen[sl]!.macros,
                    }])),
                }
              : null}
            date={date}
            dayMove={dayMove}
            onEatingOut={markOut ? size => markOut(slot, size) : undefined}
            onRegenerate={onRegenerateSlot}
            onMakeOneNew={upcoming ? undefined : onMakeOneNew}
            onFindMore={upcoming ? undefined : onFindMoreOptions}
            onOpenMyMeals={onOpenMyMeals}
            checkAlternative={alt => checkMealAgainstRestrictions(alt.name, alt.ingredients, dietaryPreferences, avoidFoods)}
            loggedEvents={loggedBySlot[slot] ?? []}
            restriction={restrictionBySlot[slot] ?? null}
            onLog={async option => {
              // Said, never a tick that quietly reverts (the lead's review, 29 Nov 2026): the row shows this.
              if (!profileId) throw new Error("Your profile hasn't loaded yet, so it wasn't logged. Try again in a moment.")
              const record = logMealEaten(profileId, date, slot, option.name, {
                kcal: option.macros.calories, protein: option.macros.protein, carbs: option.macros.carbs, fat: option.macros.fat,
              })
              await reloadLogged()
              return record
            }}
            onUnlog={async clientIds => {
              const removed = await voidMealEvents(clientIds)
              // The reload runs either way — it is what puts a failed undo's
              // meal back on screen, and the message below is what explains
              // why it came back instead of leaving the user to guess.
              await reloadLogged()
              setUnlogError(removed ? null : "That meal is still logged — we couldn't reach the server. Try again in a moment.")
              return removed
            }}
            onRelog={async events => {
              if (!profileId) return
              // EXACTLY WHAT WAS LOGGED comes back: its own name and numbers, never the plan's current dish.
              for (const e of events) logMealEaten(profileId, date, slot, e.mealName, e.macros)
              await reloadLogged()
            }}
          />
  )
  // Which meal is up next: the first of today, in slot order, not yet logged
  // and with a dish to serve. Logged meals are "Eaten"; the rest are "Later".
  const { eaten: eatenSlots, upNext: upNextSlot } = mealSections({
    slots: activeSlots,
    eaten: sl => (loggedBySlot[sl] ?? []).length > 0,
    hasDish: sl => !!shownOption(sl),
    upcoming: !!upcoming,
  })

  return (
    <div data-tour="meals" className="space-y-4">
      {unrecognisedBanner ? atTop(unrecognisedBanner) : errorBanner}
      {unlogError && (
        <InsightBanner tone="warning" className="items-start justify-between">
          <span>{unlogError}</span>
          <button type="button" onClick={() => setUnlogError(null)} className="shrink-0 text-xs font-semibold underline">
            Dismiss
          </button>
        </InsightBanner>
      )}
      {blockedSlots.length > 0 && atTop(
        <InsightBanner tone="warning" className="items-start justify-between" data-testid="meals-restriction-notice">
          <span>
            {blockedSlots.length === 1
              ? `Your ${SLOT_LABEL[blockedSlots[0]].toLowerCase()} no longer fits your restrictions.`
              : `${blockedSlots.length} of ${upcoming ? `${upcoming.dayName}'s` : "today's"} meals no longer fit your restrictions.`}
            {' '}They were built before you changed them.
          </span>
          <button
            type="button"
            onClick={onRegenerateAll}
            disabled={isGenerating}
            className="shrink-0 text-xs font-semibold underline disabled:opacity-50"
          >
            {isGenerating ? 'Redoing…' : 'Redo them'}
          </button>
        </InsightBanner>
      )}
      {/* AN UPCOMING DAY'S PLANNED TOTALS AND VERDICT ARE ITS RINGS CARD NOW (W1, 11 Nov 2026), with its add-to-list. */}
      {/* Not while meals are still being built: a half-built day read as "kcal under" (the coeliac nurse, 15 Nov). */}
      {/* Not "too far to fix by changing portions" while the offer above says it can resize them (22 Dec 2026). */}
      {aroundLine && !(resizeOffered && shown.aroundEaten.kind === 'too_far') && (
        <p className="flex items-start justify-between gap-3 text-[0.75rem] text-muted-foreground" data-testid="around-eaten" data-kind={shown.aroundEaten.kind}>
          <span>{aroundLine}</span>
          {shown.aroundEaten.kind === 'resized' && (
            <button type="button" className="hit-slop-44 shrink-0 font-semibold text-primary-text" data-testid="around-eaten-undo" onClick={() => setKept(true)}>Undo</button>
          )}
          {shown.aroundEaten.kind === 'kept' && (
            <button type="button" className="hit-slop-44 shrink-0 font-semibold text-primary-text" data-testid="around-eaten-refit" onClick={() => setKept(false)}>Fit around what I ate</button>
          )}
        </p>
      )}

      {heldLine && heldAround && (
        <p className="flex items-start justify-between gap-3 text-[0.75rem] text-muted-foreground" data-testid="held-around" data-kind={heldAround.kind}>
          <span>{heldLine}</span>
          {heldAround.kind === 'resized' && onKeepHeldSizes && (
            <button type="button" className="hit-slop-44 shrink-0 font-semibold text-primary-text" data-testid="held-around-undo" onClick={() => onKeepHeldSizes(date, true)}>Undo</button>
          )}
          {heldAround.kind === 'kept' && onKeepHeldSizes && (
            <button type="button" className="hit-slop-44 shrink-0 font-semibold text-primary-text" data-testid="held-around-refit" onClick={() => onKeepHeldSizes(date, false)}>Fit around my swap</button>
          )}
        </p>
      )}

      {outLine && (
        <p className="flex items-start justify-between gap-3 text-[0.75rem] text-muted-foreground" data-testid="eating-out-line">
          <span>{outLine.text}</span>
          {outLine.undo && clearOut && (
            <button type="button" disabled={outBusy} className="hit-slop-44 shrink-0 font-semibold text-primary-text" data-testid="eating-out-undo"
              onClick={async () => { setOutBusy(true); try { await clearOut(outLine.slot, outLine.undo!.previous) } finally { setOutBusy(false) } }}>
              Undo
            </button>
          )}
        </p>
      )}

      {/* THE WORKING STATE FOR "REGENERATE ALL" (test log M22). The same two
          sentences the first build shows, because it is the same job; and a
          third that says what the dimmed meals underneath are. */}
      {regeneratingAll && (
        <div role="status" aria-live="polite" data-testid="meals-regenerating" className="flex items-start gap-3 rounded-xl bg-[color:var(--surface-raised)] px-3.5 py-3">
          <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-primary-text" aria-hidden />
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-foreground">Building your meals…</p>
            <p className="text-xs text-muted-foreground">They arrive one meal at a time — this takes up to a minute. The meals below are the ones you had, until the new ones are ready.</p>
          </div>
        </div>
      )}

      <div
        data-testid="meal-list"
        aria-busy={regeneratingAll || undefined}
        // `inert` takes the old meals out of reach of a thumb, the keyboard
        // and a screen reader while they are being replaced.
        inert={regeneratingAll}
        className={`body-panel px-[18px] py-1.5 transition-opacity [&>[data-meal-row]:last-child]:!border-b-0 ${regeneratingAll ? 'pointer-events-none opacity-45' : ''}`}
      >
        {/* DESIGN 3a (31 Oct 2026): ONE LIST IN THE DAY'S ORDER, each row carrying its own state in a status
            circle: eaten (a filled tick), next (the first of today not eaten, a glowing ring and "· next"), later (a
            faint ring, softer ink). The three groups are the same mealSections call the sections used. Nothing the
            old list showed is gone: every row opens the recipe sheet (3b) with every control it had. "Log something
            else" is the round + on the "Today's meals" row above (NutritionDisplay). An upcoming day is one plain
            list. */}
        {activeSlots.map(slot => (
          <Fragment key={slot}>
            {rowFor(slot, eatenSlots.includes(slot) ? 'eaten' : slot === upNextSlot ? 'upnext' : 'later')}
            {/* WHAT HE LOGGED HIMSELF UNDER THIS MEAL (batch 1, 4 Dec 2026): extras from the + on "Today's meals". */}
            {!upcoming && profileId && date && <ExtrasRows profileId={profileId} date={date} slot={slot} slots={activeSlots} events={extras[slot] ?? []} />}
          </Fragment>
        ))}
        {/* An extra under a meal this day does not serve (snacks switched off since) is still drawn, never lost. */}
        {!upcoming && profileId && date && (Object.keys(extras) as MealSlotName[]).filter(sl => !activeSlots.includes(sl)).map(sl => (
          <ExtrasRows key={`x-${sl}`} profileId={profileId} date={date} slot={sl} slots={activeSlots} events={extras[sl] ?? []} />
        ))}
        {/* Surfacing round — a per-slot Retry is a dead end while a
            restriction is unrecognised (every retry fails identically), and
            showing four of them would restate the false promise the top
            banner already exists to remove. The banner is the only action
            offered in this state. */}
        {!unrecognisedBanner && emptySlots.map(slot => (
          <EmptySlotRow key={slot} slot={slot} isGenerating={isGenerating} onRegenerate={onRegenerateSlot} line={emptyMealLine(slot, dietaryPreferences, avoidFoods)} />
        ))}
      </div>

      {/* THE DAY'S PLANNED TOTAL AND FREESTYLE STAND UNDER THE MEALS THEY ADD UP (2 Jan 2027, his "fix all eight"): above them
          they pushed the meals off the screen, and the total said again what the offer above had just said. */}
      {targets && !upcoming && !isGenerating && <TotalsHero offered={resizeOffered} totals={shown.totals} targets={targets} chosen={chosen} eaten={new Set((Object.keys(loggedBySlot) as MealSlotName[]).filter(sl => (loggedBySlot[sl] ?? []).length > 0))} />}
      {/* FREESTYLE, A DAY AT A TIME (his 13 Nov 2026 strategy, slice 4a): one control for the day, and its line. */}
      {freestyle && targets && (() => {
        const eatenNow = new Set((Object.keys(loggedBySlot) as MealSlotName[]).filter(sl => (loggedBySlot[sl] ?? []).length > 0))
        const on = isFreestyleDay(chosen, eatenNow)
        const dayDate = date
        const dayName = upcoming ? upcoming.dayName : 'Today'
        // Not "return (" + JSX: test:app-tour counts those as the component's own render branches.
        const control = (
          <div className="flex flex-col gap-1">
            <button type="button" disabled={freeBusy} data-testid={on ? 'freestyle-back' : 'freestyle-on'}
              className="flex min-h-[44px] items-center self-start text-[0.8125rem] font-semibold text-primary-text"
              onClick={async () => {
                setFreeBusy(true)
                try {
                  if (on) setFreeLine((await freestyle.clear(dayDate)) ? FREESTYLE_WORDS.cleared(dayName) : FREESTYLE_WORDS.notSaved)
                  else { const r = await freestyle.mark(dayDate); setFreeLine(r.ok ? FREESTYLE_WORDS.marked(dayName) : r.reason ?? FREESTYLE_WORDS.notSaved) }
                } finally { setFreeBusy(false) }
              }}>
              {on ? FREESTYLE_WORDS.back : FREESTYLE_WORDS.offer}
            </button>
            {freeLine && <p className="text-[0.75rem] text-muted-foreground" data-testid="freestyle-line">{freeLine}</p>}
          </div>
        )
        return control
      })()}

      {/* UNDER THE LIST: the allergy line (it qualifies every meal above, so
          it reads after them) and Regenerate all — kept because this is its
          ONLY call site, and dropping it to match the frame would delete the
          one way to redo a day's meals. */}
      <div className="flex items-start justify-between gap-3">
        {/* SAFETY WORDING READS AT FULL STRENGTH (1 Nov 2026, whole-app test): at muted/70 it was the faintest text on
            the tab in every theme. The secondary text colour is 9:1 or better on every theme's page. */}
        <p className="text-xs text-text-tertiary" data-testid="allergen-limit">
          Ingredients are filtered, not verified. Check labels if you have an allergy.
          {oatsLine && <span className="block" data-testid="oats-label-line">{OATS_LABEL_LINE}</span>}
        </p>
        {!upcoming && !confirmRegenerateAll && (
          <button
            type="button"
            onClick={() => setConfirmRegenerateAll(true)}
            disabled={isGenerating}
            data-testid="regenerate-all"
            className="hit-slop-44 flex shrink-0 items-center gap-1.5 text-[0.75rem] font-semibold text-muted-foreground disabled:opacity-50"
          >
            {isGenerating ? <Loader2 className="size-3 animate-spin" /> : <RefreshCw className="size-3" />}
            Regenerate all
          </button>
        )}
      </div>
      {!upcoming && confirmRegenerateAll && (
        <div role="group" aria-label="Make all new meals?" data-testid="regenerate-all-confirm" ref={n => n?.scrollIntoView({ block: 'center', behavior: 'smooth' })} className="rounded-xl border border-border bg-card p-3 text-sm">
          <p className="text-foreground">{REGENERATE_ALL_QUESTION}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              size="sm"
              data-testid="regenerate-all-yes"
              disabled={isGenerating}
              onClick={() => { setConfirmRegenerateAll(false); void onRegenerateAll() }}
            >
              Make new meals
            </Button>
            <Button size="sm" variant="outline" data-testid="regenerate-all-no" onClick={() => setConfirmRegenerateAll(false)}>
              Keep these
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * PUT THIS DAY ON THE SHOPPING LIST — the planning-ahead half of Ashley's
 * 27 Sep report. It says what it did in the words of the day, and what it
 * did NOT do: a day already on the list is not added twice, and the button
 * says so before it is tapped rather than after.
 */
export function AddDayToGrocery({ upcoming }: { upcoming: UpcomingMealDay }) {
  const [state, setState] = useState<'checking' | 'ready' | 'busy' | 'added' | 'already' | 'stale' | 'failed'>('checking')
  useEffect(() => {
    let live = true
    ;(upcoming.listState ? upcoming.listState() : upcoming.isOnGroceryList().then(on => (on ? 'on' as const : 'off' as const)))
      .then(s => { if (live) setState(s === 'stale' ? 'stale' : s === 'on' ? 'already' : 'ready') })
      .catch(() => { if (live) setState('ready') })
    return () => { live = false }
  // The day is the component's key, so this runs once per day opened.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const add = async () => {
    setState('busy')
    try {
      const result = await upcoming.onAddToGrocery()
      setState(result == null ? 'failed' : result.alreadyCovered ? 'already' : 'added')
    } catch (err) {
      console.error('Adding a day to the shopping list failed', err)
      setState('failed')
    }
  }
  const openList = (
    <button
      type="button"
      onClick={() => { window.location.hash = groceryHash() }}
      className="hit-slop-44 shrink-0 text-xs font-semibold text-primary-text"
    >
      Open list ›
    </button>
  )
  const undo = async () => {
    if (!upcoming.onRemoveFromGrocery) return
    setState('busy')
    try {
      const result = await upcoming.onRemoveFromGrocery()
      // A failed undo leaves the day ON the list and says so, rather than
      // drawing the add button over rows that are still there.
      setState(result == null ? 'added' : 'ready')
    } catch (err) {
      console.error('Taking a day off the shopping list failed', err)
      setState('added')
    }
  }
  // THE LIST NO LONGER MATCHES THE DAY (his live test, 14 Nov 2026): a meal changed after the list was made, here a
  // dinner marked as eating out. Said, with the one tap that puts it right, never "already on your list".
  if (state === 'stale' && upcoming.onRefreshGrocery) {
    const refresh = upcoming.onRefreshGrocery
    return (
      <div className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl bg-[color:var(--surface-raised)] px-3.5 py-2" data-testid="meal-day-grocery" data-state="stale">
        <span className="text-xs">{`${upcoming.dayName}'s meals changed since your shopping list was made.`}</span>
        <button
          type="button"
          className="min-h-11 shrink-0 text-[0.8125rem] font-semibold text-primary-text"
          data-testid="meal-day-grocery-refresh"
          onClick={async () => { setState('busy'); setState((await refresh()) ? 'already' : 'failed') }}
        >
          Update list
        </button>
      </div>
    )
  }
  if (state === 'added' || state === 'already') {
    return (
      <div className="flex min-h-[44px] items-center justify-between gap-3 rounded-xl bg-[color:var(--surface-raised)] px-3.5 py-2" data-testid="meal-day-grocery" data-state={state}>
        <span className="flex items-center gap-1.5 text-xs">
          <Check className="size-3.5 shrink-0 text-primary-text" />
          {state === 'added' ? `${upcoming.dayName}'s meals are on your shopping list.` : `${upcoming.dayName} is already on your shopping list.`}
        </span>
        <span className="flex shrink-0 items-center gap-3">
          {/* UNDO ONLY RIGHT AFTER THE ADD, not on a day that was already on
              the list when it opened — that one was added some other way
              (Rebuild, or another visit), and "undo" would be taking back
              something this tap never did. */}
          {state === 'added' && upcoming.onRemoveFromGrocery && (
            <button type="button" onClick={() => void undo()} className="hit-slop-44 text-xs font-semibold text-muted-foreground" data-testid="meal-day-grocery-undo">
              Undo
            </button>
          )}
          {openList}
        </span>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1.5" data-testid="meal-day-grocery" data-state={state}>
      {/* W1 (11 Nov 2026): a full-width pill at the foot of the day's rings card. */}
      <button
        type="button"
        onClick={() => void add()}
        disabled={state === 'busy' || state === 'checking'}
        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full text-[0.8125rem] font-semibold disabled:opacity-60"
        style={{ background: 'rgba(var(--glow-rgb), .12)', border: '1px solid rgba(var(--glow-rgb), .30)', color: 'var(--primary-text)' }}
        data-testid="meal-day-add-grocery"
      >
        {state === 'busy' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ShoppingCart className="size-4" aria-hidden />}
        Add {upcoming.dayName} to the shopping list
      </button>
      {state === 'failed' && (
        <p className="text-[0.75rem] text-[color:var(--role-warn-text)]">That didn't go onto the list. Try again in a moment.</p>
      )}
    </div>
  )
}

/** A slot generation asked for but couldn't fill — rendered honestly instead
 * of vanishing (its calories/protein must never get silently folded into
 * another slot's portions, which is what assembleDay's repair scale used to
 * do). Per-slot retry, matching every other slot row's own regenerate action. */
function EmptySlotRow({ slot, isGenerating, onRegenerate, line }: { slot: MealSlotName; isGenerating: boolean; onRegenerate: (slot: MealSlotName) => Promise<void>; line: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex items-center justify-between gap-3 border-t py-3" style={{ borderColor: 'var(--hairline)' }} data-testid="empty-meal" data-slot={slot}>
      <div>
        <p className="ds-label-compact">{SLOT_LABEL[slot]}</p>
        <p className="text-sm text-muted-foreground">{isGenerating ? `Still building your ${slot}…` : line}</p>
      </div>
      <Button
        size="sm"
        variant="outline"
        disabled={isGenerating || busy}
        onClick={async () => { setBusy(true); try { await onRegenerate(slot) } finally { setBusy(false) } }}
      >
        {busy ? <Loader2 className="size-3.5 animate-spin mr-1.5" /> : <RefreshCw className="size-3.5 mr-1.5" />}
        Try again
      </Button>
    </div>
  )
}

/** One hero number (today's planned calories) + a 2px progress line + a quiet tabular-mono macro row — replaces the old dual progress-bar TotalsBar. */
function TotalsHero({ totals, targets, chosen, eaten, offered = false }: { offered?: boolean; totals: MacroTargets; targets: MacroTargets; chosen: Partial<Record<MealSlotName, PoolOption>>; eaten: ReadonlySet<MealSlotName> }) {
  const useShowNumbersFlag = useShowNumbers()
  // THE ENGINE'S VERDICT, NOT A SECOND OPINION. This component had its own
  // rule for "on the number" (calories within 30 kcal, protein and carbs
  // within 10%, fat not looked at) beside the meal engine's bands for a
  // correct day — so the screen could call a day "macros off" that the engine
  // had chosen because it was on target, and the two readings two grams of
  // protein apart in the 9 Oct 2026 test log (179 g "on the number", 181 g
  // "macros off") were both, by the engine, fine. The words now come from the
  // engine (dayVerdictLabel), and an off day says WHICH number is off.
  // A FREESTYLE DAY READS ITS OWN LINE (slice 4a, his ruling "Its own label"), never "on target".
  const deltaLabel = dayLineFor(chosen, totals, targets, eaten)
  // Lit when protein is at its FLOOR (11 Dec 2026, the rulebook's Decision 4: protein is a floor, 90% of target, with
  // no penalty above it), the same answer the day's line gives.
  const proteinAchieved = targets.protein > 0 && proteinMet(totals.protein, targets.protein)
  // The day's band (green / amber / red), carried by the line's mark. A freestyle day keeps its own line and no mark.
  const band = dayBandFor(chosen, totals, targets, eaten)
  const gapSaid = offered && /\bkcal (under|over)\b/.test(deltaLabel)

  // COMPACT SINCE 2b (10 Oct 2026): the kcal LEFT is the hero now, so the
  // planned day is one quiet panel under it — still the engine's own verdict
  // (her 10 Oct "one calculation" ruling), never a second big number.
  // ONE LINE SINCE 30 OCT 2026 ("less is more"): the planned total and the verdict, no panel and no second
  // copy of the target (the hero above says it). Tapping it shows the planned protein, carbs and fat.
  const [open, setOpen] = useState(false)
  // THE STARTER TIER (slice 4b): no day total and no verdict (both are numbers); the rings card says the meals.
  if (!useShowNumbersFlag) return null
  return (
    <div data-planned-day>
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left">
        <span className="text-[0.8125rem] text-muted-foreground">
          Meals planned <span className="tabular-mono font-semibold text-foreground" data-testid="day-kcal">{Math.round(totals.calories).toLocaleString('en-GB')}</span> kcal
        </span>
        <span className="flex items-center gap-1 text-[0.75rem] text-muted-foreground">
          {/* Said once: while the offer above names the calorie gap, this row is the total alone. A gap the offer does NOT name
              (protein short on a day whose calories are fine) is still said here. */}
          {!gapSaid && band && <BandMark band={band} />}
          {!gapSaid && <span data-testid="day-verdict" data-band={band ?? undefined}>{deltaLabel}</span>}
          <ChevronDown aria-hidden className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <div className="flex items-baseline gap-4 pb-1 tabular-mono text-[0.75rem]" data-planned-macros>
          <span className={proteinAchieved ? 'text-primary-text glow-mint' : 'text-muted-foreground'}>
            {Math.round(totals.protein)} / {targets.protein} P
          </span>
          <span className="text-muted-foreground">{Math.round(totals.carbs)} / {targets.carbs} C</span>
          <span className="text-muted-foreground">{Math.round(totals.fat)} / {targets.fat} F</span>
          <span className="text-muted-foreground">target {targets.calories.toLocaleString('en-GB')}</span>
        </div>
      )}
    </div>
  )
}

/**
 * The line as DATA: the string handed to the edit and move builders, which
 * read the amount back out of it. Decimal on purpose ("1.25 tsp olive oil").
 * Two decimals since 9 Oct 2026, because spoons are now quarters and one
 * decimal would turn 1.25 into 1.3 on the way to the builder.
 */
function formatIngredient(ing: { name: string; quantity: number; unit: string }): string {
  const qty = Number.isInteger(ing.quantity) ? ing.quantity : Math.round(ing.quantity * 100) / 100
  return `${qty}${ing.unit === 'g' || ing.unit === 'ml' ? ing.unit : ` ${ing.unit}`} ${ing.name}`
}

/** The line as she READS it: the same words, with spoons in quarters (1¼ tsp, ½ tbsp). */
function displayIngredient(ing: { name: string; quantity: number; unit: string }): string {
  return kitchenLine(ing.quantity, ing.unit, ing.name)
}

/**
 * Her ruling, 18 Oct 2026 (runs 7-10, H36): "Dry, plus cooked hint" — "71g dry rice (about 200g cooked)". The line is
 * weighed raw or dry; this is only drawn beside it, never part of the line, so it can never be read as an ingredient.
 */
function CookedHint({ ing }: { ing: { name: string; quantity: number; unit: string } }) {
  const hint = cookedHint(ing)
  if (hint) return <span data-testid="ingredient-cooked-hint" className="text-muted-foreground"> ({hint})</span>
  // A food eaten in pieces says how many beside its grams: "76g wholemeal bread (2 slices)" (18 Nov 2026).
  const pieces = pieceHint(ing)
  return pieces ? <span data-testid="ingredient-piece-hint" className="text-muted-foreground"> ({pieces})</span> : null
}

function MealSlotRow({
  sizedUsual = null,
  profileId,
  isFavourite,
  onToggleFavourite,
  slot,
  isFirst,
  option,
  methodRules,
  alternatives,
  expanded,
  onToggle,
  onSwap,
  onUndoSwap,
  onRegenerate,
  onMakeOneNew,
  onFindMore,
  onOpenMyMeals,
  checkAlternative,
  loggedEvents,
  restriction,
  onLog,
  onUnlog,
  onRelog,
  editContextFor,
  moveContext,
  onMealPickApplied,
  upcoming,
  date,
  dayMove,
  onEatingOut,
  variant = 'later',
}: {
  /** Marks this meal out at a size (his "Ask: light/normal/big"); resolves to null when it landed, else the reason. */
  onEatingOut?: (size: EatingOutSize) => Promise<string | null>
  /**
   * DESIGN HANDOFF 2b, 10 Oct 2026. 'upnext': the first meal of today not
   * yet logged, as a card with Log it / Swap / method. 'later': a plain row
   * (today's other unlogged meals, and every meal of an upcoming day).
   * 'eaten': a logged meal, with its tick. Whichever look, tapping it opens
   * the same full row underneath, with every control it always had.
   */
  variant?: 'upnext' | 'later' | 'eaten'
  profileId: string | undefined
  /** An upcoming day's row: no logging, no regenerate — see UpcomingMealDay. */
  upcoming: boolean
  /** Whether this meal is already hearted — owned by the parent so every row agrees. */
  isFavourite: boolean
  /** Returns the new state, or null when the write failed and the heart should not move. */
  onToggleFavourite: (option: PoolOption, next: boolean) => Promise<boolean | null>
  slot: MealSlotName
  isFirst: boolean
  option: PoolOption | null
  /** "Your usual, sized to today's targets." when a meal of his is served at a different size (slice 4c), else null. */
  sizedUsual?: string | null
  /**
   * Her restrictions TODAY, for the cooking steps (11 Oct 2026): a method
   * naming a food she must not eat, or one the dish does not have, is not
   * drawn — re-checked here, not trusted from verification, so a restriction
   * added after the meal was made hides its steps at once.
   */
  methodRules: MethodRules
  alternatives: PoolOption[]
  expanded: boolean
  onToggle: () => void
  onSwap: (slot: MealSlotName, chooseName: string) => Promise<boolean | void>
  onUndoSwap?: (slot: MealSlotName) => Promise<boolean>
  onRegenerate: (slot: MealSlotName) => Promise<void>
  onMakeOneNew?: (slot: MealSlotName) => Promise<{ option: PoolOption } | { error: string }>
  onFindMore?: (slot: MealSlotName) => Promise<{ added: string[]; error?: string }>
  /** Opens Profile at "My meals" (his 11 Nov 2026 "My usual meals first": a route from where he swaps a meal). */
  onOpenMyMeals?: () => void
  /**
   * The swap panel's own restriction re-check. The CHOSEN meal has been
   * re-checked on display since the almond-butter fix; the ALTERNATIVES
   * offered beside it never were — a restriction recorded after generation
   * could sit tappable in this very list (found by the meal-system
   * investigation, 1 Sep 2026). A blocked option stays visible with the
   * reason, disabled — silently hiding it would make the pool look thinner
   * than it is for no stated cause.
   */
  checkAlternative: (alt: PoolOption) => MealRestrictionVerdict
  /** Every event logged against this slot today, oldest first. More than one means it was logged more than once and is being counted more than once. */
  loggedEvents: MealEventRecord[]
  /** Null when there is no meal to check; ok:true when it passes. */
  restriction: MealRestrictionVerdict | null
  /** Resolves with the record written, so the circle's Undo can take back exactly that one. */
  onLog: (option: PoolOption) => Promise<MealEventRecord | void>
  /** Resolves whether every copy was taken off (false: the write failed and the meal is still logged). */
  onUnlog: (clientIds: string[]) => Promise<boolean>
  /** Puts back exactly what an un-log took off, from its own records (her 8 Nov 2026 "Undo line"). */
  onRelog: (events: MealEventRecord[]) => Promise<void>
  /** Null when the screen cannot finish an edit (no profile, no targets, no pick path) — the row menu then doesn't render at all. */
  editContextFor: (option: PoolOption) => MealFoodEditContext | null
  /** Null for the same reasons editContextFor is — the Move control then doesn't render either. */
  moveContext: MealMoveContext | null
  onMealPickApplied?: (slot: MealSlotName, chosenName: string) => Promise<boolean>
  /** The day this list is for. */
  date: string
  /** Swapping this meal with another day's. Absent: no day to swap with. */
  dayMove?: MealDayMoveController
}) {
  const useShowNumbersFlag = useShowNumbers()
  const [busy, setBusy] = useState(false)
  const [favouriteBusy, setFavouriteBusy] = useState(false)
  // THE HEART'S FAILURE IS SAID. Until 9 Oct 2026 a heart that did not save
  // did nothing at all on screen and wrote "Couldn't save ..." to a console
  // nobody reads (M21) — and it had never once saved. The heart still does
  // not move on a failed write; now a line under the row says why not.
  const [favouriteError, setFavouriteError] = useState<string | null>(null)
  const [moveOpen, setMoveOpen] = useState(false)
  const [outOpen, setOutOpen] = useState(false)
  const [outError, setOutError] = useState<string | null>(null)
  const [outSaving, setOutSaving] = useState<EatingOutSize | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [addNote, setAddNote] = useState<string | null>(null)
  const [moveNote, setMoveNote] = useState<string | null>(null)
  /** Set while a swap between days can still be put back from this row (30 Sep 2026). */
  const [moveUndo, setMoveUndo] = useState<MealMoveUndo | null>(null)
  const [undoBusy, setUndoBusy] = useState(false)
  /** Which ingredient line has its edit open, by index. One at a time. */
  const [editingLine, setEditingLine] = useState<number | null>(null)
  const [editNote, setEditNote] = useState<string | null>(null)
  /** Set while the last food edit or addition on this row can be put back (2 Nov 2026: every change offers Undo). */
  const [editUndo, setEditUndo] = useState<MealEditUndo | null>(null)
  const runEditUndo = async () => {
    if (!editUndo || !profileId || !onMealPickApplied) return
    setUndoBusy(true)
    const ok = await undoMealEdit(profileId, editUndo, onMealPickApplied)
    setUndoBusy(false)
    setAddNote(null)
    // SAID EITHER WAY: a put-back that did not happen keeps its button, so it can be tried again.
    if (ok) { setEditUndo(null); setEditNote('Put back as it was') }
    else setEditNote("Couldn't put that back just now. Try again in a moment")
  }
  const [findingMore, setFindingMore] = useState(false)
  const [findMoreNote, setFindMoreNote] = useState<string | null>(null)
  // Fix 4.3 (ux-sweep) — generateMealPools now rejects a same-named
  // proposal at the source, but a pool persisted before that fix can still
  // carry duplicate names; deduping here too means an already-onboarded
  // profile's swap list can't show the chosen meal a second time under a
  // near-identical macro reading, or a count that doesn't match what's
  // actually listed, until their next regenerate flushes the old pool.
  const seenNames = new Set<string>()
  const allOtherOptions = alternatives.filter(o => {
    const key = o.name.trim().toLowerCase()
    if (key === option?.name.trim().toLowerCase()) return false
    if (seenNames.has(key)) return false
    seenNames.add(key)
    return true
  })
  // A DEEP POOL IS A LONG LIST (9 Nov 2026, his "much deeper pool"): every option stays choosable, but the list
  // opens on a short one, this week's dishes first, with a search over all of them and a button for the rest. The
  // order is the week's menu order (meal-menu.ts), so the dishes the week is drawn from lead; nothing is hidden.
  const [swapQuery, setSwapQuery] = useState('')
  const [showAllSwaps, setShowAllSwaps] = useState(false)
  const SWAP_SHORT_LIST = 8
  const longSwapList = allOtherOptions.length > SWAP_SHORT_LIST + 4
  const orderedOptions = useMemo(() => {
    if (!longSwapList) return allOtherOptions
    const first = menuForSlot(allOtherOptions, menuWeekOf(date))
    const firstSet = new Set(first)
    return [...first, ...allOtherOptions.filter(o => !firstSet.has(o))]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alternatives, option?.name, date, longSwapList])
  const query = swapQuery.trim().toLowerCase()
  const otherOptions = !longSwapList ? allOtherOptions
    : query ? orderedOptions.filter(o => o.name.toLowerCase().includes(query))
    : showAllSwaps ? orderedOptions : orderedOptions.slice(0, SWAP_SHORT_LIST)

  // WHAT ELSE A SWAP CHANGED, said after the tap (runs 3-4, M34: swapping
  // lunch changed the snack recipe and nothing said so). The same trial the
  // add-food sheet runs; only the changes on this day are named. Since her
  // 10 Oct ruling ("Resize, else leave") a swap to one of the plan's own
  // dishes keeps the other dishes and the day's own line says the resize, so
  // only a DIFFERENT dish is named here: the rare day the hold could not keep
  // (one dish would be on the plate twice) and the plan's search stood.
  const [swapNote, setSwapNote] = useState<string[] | null>(null)
  // A SWAP CAN BE PUT BACK (QA round 3, 9 Nov 2026; his "every change previews and can be undone", the shape of his
  // 8 Nov "Undo line"): the dish it replaced, offered while the meal still shows the dish the swap put there.
  const [swapUndo, setSwapUndo] = useState<{ from: string; to: string } | null>(null)
  const runSwapUndo = async () => {
    if (!swapUndo) return
    setUndoBusy(true)
    // AS IT WAS, not the old dish pinned (QA walk, 10 Nov 2026): the action knows whether the meal had a pick before the
    // swap, and clears it if not, so the day's other meals go back too. Today only; another day's row swaps back.
    const saved = onUndoSwap && !upcoming ? await onUndoSwap(slot) : await onSwap(slot, swapUndo.from)
    setUndoBusy(false)
    // SAID EITHER WAY: a put-back that did not happen keeps its button, so it can be tried again.
    if (saved === false) { setSwapNote(["Couldn't put that back just now. Try again in a moment"]); return }
    setSwapUndo(null)
    setSwapNote(['Put back as it was'])
  }
  const handleChoose = (name: string) => swapTo(name, alternatives.find(o => o.name === name))
  /** Swaps this meal to `name`: the trial first (what else moves), then the write, then the line and its Undo. */
  const swapTo = async (name: string, picked: PoolOption | undefined) => {
    setBusy(true)
    const from = option?.name ?? null
    try {
      const trial = picked && dayMove?.knockOn && date
        // `true`: picked is ALREADY one of the meal's options, pinned as the real swap pins it (the coach's swap trial
        // passes the same). Without it the trial added a tagged copy, which re-planned the day, and the sheet named a
        // dinner change the swap never made (1 Nov 2026, whole-app test, swap sheet).
        ? await dayMove.knockOn(date, slot, picked, true).catch(() => null)
        : null
      const saved = await onSwap(slot, name)
      // Back to the recipe, where the knock-on line and the new dish are.
      setTab('recipe')
      // A SWAP THAT DID NOT SAVE CHANGED NOTHING, so it names nothing it changed (QA round 3, 9 Nov 2026: the trial's
      // lines were drawn under a dinner that had not moved). `false` is the swap saying so; nothing returned is a
      // caller that does not report, read as before.
      if (saved === false) { setSwapNote([didNotSave('That swap')]); setSwapUndo(null); return }
      setSwapUndo(from && from !== name ? { from, to: name } : null)
      const sameDay = trial?.changes.filter(c => c.date === date && c.slot !== slot && c.kind === 'dish') ?? []
      // AND EVERY OTHER DAY IT CHANGED (QA round 3, 9 Nov 2026): a swap re-makes tomorrow's leftover lunch from the
      // dinner now served, and that day can then re-plan; the trial knew and the sheet filtered it out.
      const notes = [...sameDay.map(swapKnockOnLine), ...(trial?.elsewhere ?? [])]
      setSwapNote(notes.length > 0 ? notes : null)
    } finally {
      setBusy(false)
    }
  }

  const handleFavouriteToggle = async () => {
    if (!option || favouriteBusy) return
    setFavouriteBusy(true)
    try {
      // THE HEART DOES NOT MOVE UNTIL THE WRITE LANDS. Every other control on
      // this card reports a failed write rather than showing the change
      // anyway, and a heart is the easiest thing in the app to flip
      // optimistically and quietly lose.
      setFavouriteError(null)
      const saved = await onToggleFavourite(option, !isFavourite)
      if (saved === null) setFavouriteError(didNotSave(isFavourite ? 'Taking this off your favourites' : 'This favourite'))
    } finally {
      setFavouriteBusy(false)
    }
  }

  // ONLY THIS MEAL (his ruling 10 Nov 2026, over a warning first and over leaving it): Regenerate used to rebuild the
  // meal's whole list of options, and the week's menu is drawn from that list, so other days' meals changed with no
  // word. Now one new dish is made for today and the meal is SWAPPED to it, down the swap's own road: the same trial,
  // the same line under the meal, the same Undo, and the day's other dishes kept.
  const handleRegenerate = async () => {
    if (!onMakeOneNew) {
      setBusy(true)
      try { await onRegenerate(slot) } finally { setBusy(false) }
      return
    }
    setBusy(true)
    let made: { option: PoolOption } | { error: string }
    try { made = await onMakeOneNew(slot) } catch { made = { error: "I couldn't make a new one just now. Yours is as it was." } } finally { setBusy(false) }
    // NOTHING MADE: said here, in the meal's own sheet, where the tap was. The page's error line is behind the sheet,
    // and a tap that changes nothing and says nothing in view reads as a dead button (read off a screenshot).
    if ('error' in made) { setTab('recipe'); setSwapUndo(null); setSwapNote([made.error]); return }
    await swapTo(made.option.name, made.option)
  }

  const blocked = restriction != null && !restriction.ok
  // A FREESTYLE MEAL WITH NOTHING IN IT YET (slice 4a) has nothing to log: logging it would record an empty meal as
  // eaten. It says what to do instead.
  const emptyFreestyle = !!option && isFreestyle(option) && option.ingredients.length === 0

  const isLogged = loggedEvents.length > 0
  // WHAT YOU ATE, NOT WHAT THE PLAN NOW SAYS — roadmap item 9. `option` is
  // re-derived from the current pools on every render, so swapping this slot
  // or adding a food to it after logging used to leave the NEW meal's name
  // sitting above the OLD meal's calories. An earlier comment below called
  // that "considered and kept"; Ashley's item 9 overrides it — a record of
  // what was eaten must not be rewritten by a later change of mind. The event
  // carries its own name, copied at log time, and this is the one place the
  // screen reads it.
  const loggedName = loggedEvents[0]?.mealName ?? null
  const displayName = isLogged && loggedName ? loggedName : option?.name ?? ''
  // The plan has moved on from what was eaten. Said once, in the expanded
  // view, so the macros and ingredients below it are attributable.
  const planMovedOn = isLogged && loggedName != null && option != null && loggedName !== option.name
  // THE HEADER'S NUMBERS ARE THE NAME'S (whole-app QA walk, 7 Nov 2026): the name above came from the log while the
  // calories and P · C · F beside it came from the plan's current dish, so after a swap the sheet paired "Overnight
  // Oats" with the new dish's 612 kcal. One serving as logged, the same record the name is read from.
  const headerMacros = isLogged && loggedEvents[0]?.macros
    ? { calories: loggedEvents[0].macros.kcal, protein: loggedEvents[0].macros.protein, carbs: loggedEvents[0].macros.carbs, fat: loggedEvents[0].macros.fat }
    : option?.macros ?? null
  // Only meaningful when the eaten meal IS still this slot's option: the
  // ledger stores no ingredients, so for anything else there is nothing to
  // check and the honest output is silence rather than a guess.
  const eatenNote = isLogged && !planMovedOn && restriction && !restriction.ok
    ? describeEatenBeforeChange(restriction)
    : null
  // Logged more than once: the ledger counts every one of these, so this is
  // the true contribution of this row to today's totals, not option.macros.
  const duplicated = loggedEvents.length > 1
  const loggedKcal = loggedEvents.reduce((sum, e) => sum + (e.macros?.kcal ?? 0), 0)

  // "TAKEN OFF · UNDO" — her ruling 8 Nov 2026, "Undo line" (over asking first and over leaving it silent): a tap on
  // "Logged" un-logs at once and says so beside the button, with one tap to put back exactly what it took off.
  const [unlogged, setUnlogged] = useState<MealEventRecord[] | null>(null)
  const handleRelog = async () => {
    if (!unlogged) return
    setBusy(true)
    try { await onRelog(unlogged); setUnlogged(null) } finally { setBusy(false) }
  }

  // THE CIRCLE (W12), and his device check of 29 Nov 2026: the row took several seconds to change, showed no Undo, and
  // a second tap logged the meal TWICE, because the log is queued at once while the day's list is re-read from the
  // server, which has not caught up. So the circle answers from what it just did: the tick and the Undo show at once,
  // a failed write puts them back, and while a tap is saving or the list has not caught up, another tap does nothing.
  // A tick on a meal already logged never logs it again.
  const [tickedNow, setTickedNow] = useState(false)
  const [logFailed, setLogFailed] = useState<string | null>(null)
  const logFailedLine = logFailed && <p className="flex items-center gap-1 pb-2 text-[0.75rem] text-muted-foreground" role="alert" data-testid="meal-log-failed">{logFailed}</p>
  const [shownAs, setShownAs] = useState<boolean | null>(null)
  const saving = useRef(false)
  const pendingLog = useRef<Promise<MealEventRecord | void> | null>(null)
  const circleLogged = shownAs ?? isLogged
  // The row's mark and its "· eaten" follow the tap at once, not the re-read.
  const shownVariant = shownAs === null ? variant : shownAs ? 'eaten' : variant === 'eaten' ? 'later' : variant
  // The list has caught up with the tap: stop answering for it. A list that never catches up is let go after 20 s.
  useEffect(() => {
    if (shownAs === null) return
    if (shownAs === isLogged) { setShownAs(null); return }
    const t = setTimeout(() => setShownAs(null), 20000)
    return () => clearTimeout(t)
  }, [shownAs, isLogged])
  // ONE GUARD FOR BOTH (the lead's review, 29 Nov 2026): the sheet's "I ate this" / "Logged" goes through this too, so
  // a tick then the sheet's button on a slow connection cannot log the meal twice. A flagged meal cannot be logged as
  // eaten (a warning you can tap straight past is decorative); taking a log off is always allowed. Taking off means ALL
  // of them, so no second copy keeps counting while the button reads "I ate this".
  const toggleLogged = async (fromTick: boolean) => {
    if (!option || saving.current || shownAs !== null) return
    const logIt = !isLogged
    if (logIt && (blocked || emptyFreestyle)) return
    saving.current = true
    setLogFailed(null)
    setShownAs(logIt)
    setTickedNow(fromTick && logIt)
    try {
      if (logIt) {
        setUnlogged(null)
        const p = onLog(option)
        pendingLog.current = p
        await p
      } else {
        const was = loggedEvents
        if (await onUnlog(was.map(e => e.clientId))) setUnlogged(was)
        else setShownAs(null)
      }
    } catch (e) {
      setShownAs(null)
      setTickedNow(false)
      setLogFailed(e instanceof Error && e.message ? e.message : "That didn't save. Try again in a moment.")
    } finally {
      saving.current = false
      pendingLog.current = null
    }
  }
  // Undo of a tick puts the day back as it was, at once on screen: the log goes (the very record the tick wrote, once
  // its write has landed), and no second "taken off" line follows it. A failed take-off shows the meal logged again.
  const undoTick = async () => {
    setTickedNow(false)
    setShownAs(false)
    let ids = loggedEvents.map(e => e.clientId)
    if (pendingLog.current) {
      try { const rec = await pendingLog.current; if (rec) ids = [rec.clientId] } catch { setShownAs(null); return }
    }
    saving.current = true
    try {
      if (!(await onUnlog(ids))) setShownAs(null)
      setUnlogged(null)
    } finally { saving.current = false }
  }
  const tickCircle = () => toggleLogged(true)
  const handleLogToggle = () => toggleLogged(false)

  const method = option ? methodToShow(option.prep, option.ingredients, methodRules) : ''
  const hasMethod = method.length > 0
  // NOT ONCE EATEN (whole-app QA walk, 7 Nov 2026): the log is what the day counts and shows, so a swap changed nothing
  // she could see except re-sizing the rest of the day around a dish she never ate. Moving a meal to another day and
  // moving calories between meals already refuse an eaten meal; the coach's swap says the same sentence.
  const canSwap = !isLogged && (allOtherOptions.length > 0 || !!onFindMore)
  const kcalShown = Math.round(isLogged ? loggedKcal : (option?.macros.calories ?? 0))
  // THE ROW'S P · C · F (3a) is what its kcal is: what was logged when it was, the plan's dish when not.
  const rowMacros = isLogged
    ? loggedEvents.reduce((sum, e) => ({ protein: sum.protein + (e.macros?.protein ?? 0), carbs: sum.carbs + (e.macros?.carbs ?? 0), fat: sum.fat + (e.macros?.fat ?? 0) }), { protein: 0, carbs: 0, fat: 0 })
    : { protein: option?.macros.protein ?? 0, carbs: option?.macros.carbs ?? 0, fat: option?.macros.fat ?? 0 }
  // LATER MEALS ARE SOFTER INK, NEVER LOWER OPACITY (3a): --text-tertiary is a theme colour that keeps its contrast
  // on every canvas, where an opacity would fade the words under 4.5:1. An upcoming day has no "later" — nothing
  // on it has happened — so its names stay in full ink.
  const soft = variant === 'later' && !upcoming
  const kcalColor = duplicated ? 'var(--role-warn-text)' : variant === 'eaten' ? 'var(--primary-text)' : soft ? 'var(--text-tertiary)' : 'var(--foreground)'

  // THE RECIPE SHEET (3b) opens over a dimmed list and is the expanded meal: everything the open row had. Which
  // half it shows, Recipe or Swap, is the sheet's own state, back on Recipe each time it opens.
  const [tab, setTab] = useState<'recipe' | 'swap'>('recipe')
  const sheetOpen = expanded && !!option
  const sheetRef = useRef<HTMLDivElement | null>(null)
  // The phone's Back closes the meal sheet, as Escape and the scrim do (his device test, 29 Nov 2026: it went to Home).
  useBackCloses(sheetOpen, onToggle)
  useEffect(() => {
    if (!sheetOpen) return
    setTab('recipe')
    // The page under a sheet does not scroll, Escape closes it, and focus goes into it (without jumping the page).
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    sheetRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onToggle() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = before; window.removeEventListener('keydown', onKey) }
  // onToggle is a fresh closure every render; the sheet only cares about opening and closing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOpen])
  // A move's receipt and its Undo are on screen where the move was made (revealBelowTap: the sheet's own body).
  const moveNoteRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => { if (moveNote) revealBelowTap(moveNoteRef.current) }, [moveNote])

  return (
    <div
      data-meal-row={slot}
      data-variant={variant}
      style={{ borderBottom: '1px solid var(--hairline)' }}
    >
      <div className="flex items-center gap-3">
      {/* THE CIRCLE IS "I ATE THIS" — his ruling 29 Nov 2026, "Tick = I ate this" (W12: it looked like a tick box and only
          opened the meal). One tap logs the meal as eaten, a tap on a ticked circle takes the log off, each with an Undo
          line under the row; the rest of the row still opens the meal. Today's meals only: a day ahead draws no circle
          at all (22 Dec 2026; it looked tappable and did nothing), and a meal that clashes with a restriction cannot be ticked, as its sheet's button cannot. */}
      {option && !upcoming ? (
        <button
          type="button"
          onClick={() => void tickCircle()}
          disabled={busy || ((blocked || emptyFreestyle) && !circleLogged)}
          aria-pressed={circleLogged}
          aria-label={circleLogged ? `${SLOT_LABEL[slot]} is logged as eaten. Take it off` : `I ate this: log ${SLOT_LABEL[slot].toLowerCase()} as eaten`}
          className="hit-slop-44 flex size-[26px] shrink-0 items-center justify-center rounded-full border-0 bg-transparent p-0 disabled:opacity-60"
          data-meal-tick={slot}
        >
          <MealStatus variant={shownVariant} />
        </button>
      ) : upcoming ? null : <MealStatus variant={variant} />}
      <button
        type="button"
        onClick={onToggle}
        disabled={!option}
        aria-haspopup="dialog"
        aria-expanded={sheetOpen}
        className="flex min-h-[62px] min-w-0 flex-1 items-center gap-3 py-2.5 text-left disabled:cursor-default"
      >
        {/* M2 (11 Nov 2026): the name and the calories on the top line, the split bar and its legend the full width under
            both, so the legend reads on one line. */}
        <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
        <span className="min-w-0 flex-1">
          {/* M2 (11 Nov 2026): "· eaten" once logged, "· leftovers" in amber when it is last night's dinner. */}
          <span className={`block text-[0.8125rem] ${variant === 'upnext' ? 'font-semibold text-primary-text' : 'text-muted-foreground'}`}>
            {SLOT_LABEL[slot]}{variant === 'upnext' ? ' · next' : ''}{shownVariant === 'eaten' && !upcoming ? ' · eaten' : ''}
            {option?.leftoverFrom === 'dinner' && !(isLogged && loggedName != null && loggedName !== option.name) && <span data-testid="meal-row-leftovers" style={{ color: 'var(--role-warn-text)' }}> · leftovers</span>}
            {expanded ? ' · open' : ''}
          </span>
          {option ? (
            /* NOT a hard one-line cut: Ashley, 3 Sep 2026, could not read a
               long meal name. Two lines on the row, all of it in the sheet. */
            <span data-meal-name={slot} className="mt-0.5 block line-clamp-2 text-[1.0625rem] font-semibold leading-[1.25]" style={{ color: soft ? 'var(--text-tertiary)' : 'var(--foreground)' }}>
              {displayName}
            </span>
          ) : (
            <span className="mt-0.5 block text-sm text-muted-foreground" data-testid="meal-slot-all-clash-note">
              {alternatives.length > 0 && alternatives.every(a => a.breaksRestriction) ? 'Nothing saved fits what you avoid' : 'No option generated'}
            </span>
          )}
        </span>
        {option && (
          <span className="flex shrink-0 items-center gap-1.5 pt-0.5">
            {useShowNumbersFlag && (<span className="flex min-w-[44px] flex-col items-end">
              <span className="flex items-center gap-1.5">
                <KcalSwatch />
                <span data-testid="meal-row-kcal" data-slot={slot} className="tabular-mono text-[1.25rem] font-bold leading-none tracking-[-.02em]" style={{ color: kcalColor }}>
                  {kcalShown.toLocaleString('en-GB')}{duplicated ? ` ×${loggedEvents.length}` : ''}
                </span>
              </span>
              <span className="mt-1 text-[0.8125rem] font-semibold text-muted-foreground">kcal</span>
            </span>)}
            <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
          </span>
        )}
        </span>
        {option && <MealMacros protein={rowMacros.protein} carbs={rowMacros.carbs} fat={rowMacros.fat} className="mt-2" />}
        </span>
      </button>
      </div>

      {/* THE CIRCLE'S UNDO LINE (his 8 Nov "Undo line", on the row where the tap was). */}
      {!sheetOpen && logFailedLine}
      {!sheetOpen && tickedNow && circleLogged && (
        <p className="-mt-1 flex items-center gap-1 pb-2 pl-[38px] text-[0.75rem] text-muted-foreground" role="status" data-testid="meal-tick-undo-line">
          {SLOT_LABEL[slot]} logged as eaten ·
          <button type="button" className="hit-slop-44 font-semibold text-primary-text" onClick={() => void undoTick()} data-testid="meal-tick-undo">Undo</button>
        </p>
      )}
      {!sheetOpen && unlogged && !circleLogged && (
        <p className="-mt-1 flex items-center gap-1 pb-2 pl-[38px] text-[0.75rem] text-muted-foreground" role="status" data-testid="meal-untick-undo-line">
          {SLOT_LABEL[slot]} taken off what you ate ·
          <button type="button" className="hit-slop-44 font-semibold text-primary-text" disabled={busy} onClick={() => void handleRelog()} data-testid="meal-untick-undo">Undo</button>
        </p>
      )}

      {eatenNote && (
        /* QUIET, AND NOT AN INSTRUCTION — Ashley's ruling, 9 Sep 2026. Muted
           rather than warn-coloured, no icon, no "swap it": the meal is eaten
           and there is nothing left to do about it.
           ON THE ROW, NOT ONLY IN THE SHEET. The first build put it behind a
           tap, which the browser driver caught: someone who has just added an
           allergen tag is exactly the person who should not have to go looking
           for the sentence that says this morning's meal contained it. */
        <p className="-mt-1 pb-2 pl-[38px] text-[0.75rem] leading-snug text-muted-foreground">
          {eatenNote}
        </p>
      )}

      {!option && !upcoming && (
        <Button variant="ghost" size="sm" onClick={handleRegenerate} disabled={busy} className="mb-2 ml-[30px] h-7 px-2 text-xs">
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : 'Generate'}
        </Button>
      )}

      {sheetOpen && option && (
        /* THE SHEET (3b). Fixed over the page and drawn INSIDE its row, so the row still holds every control
           it opens (the tour, the drivers and a screen reader all find them where they were). */
        <div className="fixed inset-0 z-50" data-meal-sheet-root>
          <div aria-hidden className="absolute inset-0" style={{ background: 'rgba(8, 6, 20, .62)' }} onClick={onToggle} data-meal-sheet-scrim />
          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label={`${SLOT_LABEL[slot]}: ${displayName}`}
            tabIndex={-1}
            data-meal-sheet={slot}
            data-tour="mealsheet"
            className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[86dvh] max-w-md flex-col rounded-t-[26px] outline-none"
            style={{ background: 'var(--surface-deep)', borderTop: '1px solid var(--hairline)', boxShadow: '0 -20px 40px rgba(0, 0, 0, .45)' }}
          >
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-4 pt-2.5" data-meal-sheet-scroll>
              <span aria-hidden className="h-1 w-10 shrink-0 self-center rounded-full" style={{ background: 'color-mix(in srgb, var(--foreground) 22%, transparent)' }} />

              {/* HEADER: what this is, its calories in bold and the same P · C · F the rows use. The heart and the
                  close sit at its right. */}
              <div className="flex shrink-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[0.8125rem] font-semibold text-muted-foreground">
                    {SLOT_LABEL[slot]} · {isLogged ? 'eaten' : 'planned'}
                  </p>
                  <h3 className="mt-1 text-[1.375rem] font-bold leading-[1.15] tracking-[-.02em]">{displayName}</h3>
                  {useShowNumbersFlag && (<div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="flex items-baseline gap-1" data-testid="meal-sheet-kcal">
                      <span className="tabular-mono text-[0.9375rem] font-bold">{Math.round(headerMacros?.calories ?? option.macros.calories)}</span>
                      <span className="text-[0.75rem] text-muted-foreground">kcal</span>
                    </span>
                    <MacroLine protein={headerMacros?.protein ?? option.macros.protein} carbs={headerMacros?.carbs ?? option.macros.carbs} fat={headerMacros?.fat ?? option.macros.fat} />
                  </div>)}
                </div>
                <div className="flex shrink-0 items-center">
                  {/* Testers only (tester toolkit, 25 Nov 2026): a report that names this meal. */}
                  <TesterReportFlag area="meals" itemLabel={`${SLOT_LABEL[slot]}: ${displayName}`} />
                  {/* THE HEART — Ashley, 19 Sep 2026, from four options. The app never
                      asks whether a meal was any good; she says so when she wants to.
                      She rejected asking after every meal, asking once a day, and
                      inferring it from what got logged.

                      IT IS NOT A BOOKMARK. A hearted meal is kept when everything
                      else is regenerated, the same protection a meal the coach was
                      asked for by name already gets — so the tap has a consequence
                      on the next screen rather than only in a table. It also reaches
                      the coach, which the favourites list has always done and the
                      screen has never been able to add to. */}
                  {profileId && (
                    <button
                      type="button"
                      onClick={() => void handleFavouriteToggle()}
                      disabled={favouriteBusy}
                      aria-pressed={isFavourite}
                      aria-label={isFavourite ? `Remove ${option.name} from your favourites` : `Save ${option.name} as a favourite`}
                      title={isFavourite ? 'A favourite — kept when you regenerate' : 'Save as a favourite'}
                      className="flex size-11 items-center justify-center"
                      data-meal-favourite={option.name}
                      data-meal-favourite-on={isFavourite ? 'yes' : 'no'}
                    >
                      <Heart className={`size-[18px] ${isFavourite ? 'fill-current text-primary' : 'text-muted-foreground'}`} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onToggle}
                    aria-label="Close"
                    className="hit-slop-44 flex size-9 items-center justify-center rounded-full"
                    style={{ background: 'var(--surface-raised)' }}
                    data-meal-sheet-close
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </div>
              </div>
              {favouriteError && (
                <p role="status" className="-mt-2 text-[0.75rem] text-[color:var(--role-warn-text)]" data-testid="meal-favourite-error">{favouriteError}</p>
              )}

              {/* RECIPE / SWAP. The swap tab is there whenever the open row had a swap (other dishes, or "More
                  options" to find some). */}
              {canSwap && (
                <div role="tablist" className="flex shrink-0 rounded-xl p-[3px]" style={{ background: 'var(--surface-raised)' }}>
                  {(['recipe', 'swap'] as const).map(t => (
                    <button
                      key={t}
                      type="button"
                      role="tab"
                      aria-selected={tab === t}
                      onClick={() => setTab(t)}
                      className="hit-slop-44 h-[38px] flex-1 rounded-[10px] text-[0.78125rem]"
                      style={tab === t ? { background: 'var(--secondary)', color: 'var(--foreground)', fontWeight: 600 } : { color: 'var(--muted-foreground)' }}
                      data-meal-sheet-tab={t}
                    >
                      {t === 'recipe' ? 'Recipe' : allOtherOptions.length > 0 ? `Swap · ${allOtherOptions.length}` : 'Swap'}
                    </button>
                  ))}
                </div>
              )}
              {(swapNote || (swapUndo && option?.name === swapUndo.to && !isLogged)) && (
                <div className="flex items-start gap-3">
                  <p className="min-w-0 flex-1 text-[0.75rem] text-muted-foreground" data-testid="swap-knock-on">{swapNote ? swapNote.join(' ') : `Swapped to ${swapUndo?.to}.`}</p>
                  {swapUndo && option?.name === swapUndo.to && !isLogged && (
                    <button type="button" className="hit-slop-44 shrink-0 text-[0.75rem] font-semibold text-primary-text" disabled={undoBusy} onClick={() => void runSwapUndo()} data-testid="swap-undo">Undo</button>
                  )}
                </div>
              )}

              {tab === 'recipe' && (
                <>
                  {/* LOGGED AS SOMETHING ELSE (Marcus, 15 Nov 2026): the sheet drew the planned dish's ingredients and its
                      "leftovers" line under what he ate, with the explanation at the bottom. What he logged is the heading;
                      the plan's dish is one line at the top, and its recipe is not drawn. */}
                  {planMovedOn && (
                    <p className="text-[0.75rem] leading-snug text-muted-foreground" data-testid="meal-planned-instead">
                      Planned: {option.name}. You logged something else, so its recipe isn't shown.
                    </p>
                  )}
                  {!planMovedOn && option.ingredients.length > 0 && (
                    /* EVERY LINE IS A CONTROL, not a readout. Until 12 Sep 2026 the
                       coach could take a food out of a meal, swap it or resize it and
                       this screen could not — one of the parity gaps CLAUDE.md counts.
                       Tapping a line opens the same three verbs the coach has, built
                       by the same builders and applied through the same executor.
                       The lines are re-rendered from formatIngredient so the string
                       handed to the builder is exactly the one on screen. */
                    <div className="flex flex-col gap-1">
                      <span className="text-[0.8125rem] font-semibold text-muted-foreground">Ingredients</span>
                      <div className="flex flex-col">
                        {option.ingredients.map((ing, i) => {
                          const line = formatIngredient(ing)
                          const editable = editContextFor(option) !== null
                          const text = (
                            <span className="flex min-w-0 items-baseline gap-2 text-[0.78125rem] text-[color:var(--text-tertiary)]">
                              <span aria-hidden className="size-1 shrink-0 -translate-y-0.5 rounded-full" style={{ background: 'var(--muted-foreground)' }} />
                              <span className="min-w-0" data-ingredient-text>{displayIngredient(ing)}<CookedHint ing={ing} /></span>
                            </span>
                          )
                          return (
                            <div key={i}>
                              {editable ? (
                                <button
                                  type="button"
                                  className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left"
                                  data-ingredient-row={line}
                                  aria-expanded={editingLine === i}
                                  onClick={() => { setEditNote(null); setEditUndo(null); setEditingLine(prev => (prev === i ? null : i)) }}
                                >
                                  {text}
                                  <span className="shrink-0 text-[0.75rem] text-muted-foreground">Change</span>
                                </button>
                              ) : (
                                <div className="py-1">{text}</div>
                              )}
                              {editingLine === i && (() => {
                                const ctx = editContextFor(option)
                                if (!ctx || !onMealPickApplied) return null
                                return (
                                  <MealFoodEditSheet
                                    ctx={ctx}
                                    line={line}
                                    knockOn={dayMove?.knockOn}
                                    onPick={onMealPickApplied}
                                    onDone={(summary, undo) => { setEditingLine(null); setAddNote(null); setEditNote(summary); setEditUndo(undo ?? null) }}
                                    onCancel={() => setEditingLine(null)}
                                  />
                                )
                              })()}
                            </div>
                          )
                        })}
                      </div>
                      {editNote && (
                        <p className="flex items-center justify-between gap-3 text-[0.75rem] text-muted-foreground" data-testid="meal-edit-note">
                          <span>{editNote}.</span>
                          {editUndo && <button type="button" className="hit-slop-44 shrink-0 font-semibold text-primary-text" disabled={undoBusy} onClick={() => void runEditUndo()} data-testid="meal-edit-undo">Undo</button>}
                        </p>
                      )}
                    </div>
                  )}

                  {/* ADD A FOOD — the last thing on this row the coach could do and
                      the screen could not. Same builder, same verifier, same
                      executor as the coach's path; the only difference is that the
                      screen picks from the food list rather than taking free text,
                      which is strictly more honest — a food the app cannot cost is
                      never offered rather than typed and then refused. */}
                  {!planMovedOn && editContextFor(option) && onMealPickApplied && (
                    <button
                      type="button"
                      onClick={() => { setAddOpen(prev => !prev); setAddNote(null); setEditUndo(null) }}
                      className="-mt-2 flex min-h-[44px] items-center gap-1.5 self-start text-[0.75rem] font-semibold text-primary-text"
                      data-testid="meal-food-add-open"
                    >
                      <Plus className="size-3.5" aria-hidden /> Add food
                    </button>
                  )}
                  {addOpen && onMealPickApplied && (() => {
                    const ctx = editContextFor(option)
                    if (!ctx) return null
                    return (
                      <Suspense fallback={null}><MealFoodAddSheet
                        ctx={{
                          profileId: ctx.profileId, date: ctx.date, slot: ctx.slot, targets: ctx.targets,
                          mealsPerDay: ctx.mealsPerDay, includeSnacks: ctx.includeSnacks, skipBreakfast: ctx.skipBreakfast,
                          dietaryPreferences: ctx.dietaryPreferences, dislikedFoods: ctx.dislikedFoods,
                          meal: ctx.meal, afterEating: ctx.afterEating,
                        }}
                        knockOn={dayMove?.knockOn}
                        onPick={onMealPickApplied}
                        onDone={(summary, undo) => { setAddOpen(false); setEditNote(null); setAddNote(summary); setEditUndo(undo ?? null) }}
                        onCancel={() => setAddOpen(false)}
                      /></Suspense>
                    )
                  })()}
                  {addNote && (
                    <p className="flex items-center justify-between gap-3 text-[0.75rem] text-muted-foreground" data-testid="meal-add-note">
                      <span>{addNote}.</span>
                      {editUndo && <button type="button" className="hit-slop-44 shrink-0 font-semibold text-primary-text" disabled={undoBusy} onClick={() => void runEditUndo()} data-testid="meal-edit-undo">Undo</button>}
                    </p>
                  )}

                  {/* COOK ONCE, EAT TWICE — both halves of the pair, from the shared
                      phrasebook. The lunch line is the important one: without it a
                      repeated dish is indistinguishable from the day-to-day repeat
                      defect fixed the same morning, and the app would look broken to
                      exactly the person most likely to notice. */}
                  {!planMovedOn && option.leftoverFrom === 'dinner' && (
                    <p className="text-[0.75rem] text-muted-foreground" data-meal-leftover={option.name}>{COOK_ONCE.lunch}</p>
                  )}
                  {/* The batch rows below say it line by line; this sentence stands only where they cannot be drawn. */}
                  {!planMovedOn && option.reusedTomorrow === true && !(option.keepForTomorrow && cookAndKeep(option.ingredients, option.keepForTomorrow)) && (
                    <p className="text-[0.75rem] text-muted-foreground" data-meal-cook-extra={option.name}>{COOK_ONCE.dinner}</p>
                  )}
                  {/* COOK X, KEEP Y (runs 7-10, H37): the batch, line by line, so tomorrow's bigger lunch portion is a fact
                      tonight rather than a surprise tomorrow. Amounts in the kitchen's own steps, the card's own wording. */}
                  {!planMovedOn && option.reusedTomorrow === true && option.keepForTomorrow && (() => {
                    const rows = cookAndKeep(option.ingredients, option.keepForTomorrow)
                    if (!rows) return null
                    // As a cook says it (W10): counted foods counted, a cooked food kept as a share, seasonings left to the pan.
                    const said = rows.map(r => ({ r, words: cookKeepWords(r, name => isToTaste(lookupIngredient(name))) })).filter((x): x is { r: typeof x.r; words: string } => !!x.words)
                    if (said.length === 0) return null
                    return (
                      <div className="space-y-0.5 text-[0.75rem] text-muted-foreground" data-meal-cook-keep={option.name} data-meal-cook-extra={option.name}>
                        <p>{COOK_ONCE.batchHeading}</p>
                        <ul className="space-y-0.5">
                          {said.map(({ r, words }) => (
                            <li key={`${r.name}|${r.unit}`} data-cook-keep-row={r.name}>{words}</li>
                          ))}
                        </ul>
                      </div>
                    )
                  })()}

                  {/* HOW TO COOK IT, AS NUMBERED STEPS (3b). The generator has always
                      written a method and the app has always thrown it away — no field
                      on the option, no column in the table — so a meal arrived as a
                      name and a list of weighed ingredients with no instructions.
                      Rendered UNDER the ingredients on purpose: the amounts are the
                      ingredients' job, and the method never carries any.

                      RE-CHECKED ON DISPLAY, not only at generation: `method` is
                      methodToShow's answer (the amount rule, then the restriction and
                      truth check), so a method naming a food she must not eat is not
                      drawn at all. methodSteps only splits that one text into steps
                      and loses no word of it. Absent on every pool generated before
                      the column existed, and on custom meals and edited meals, which
                      genuinely have no method. */}
                  {!planMovedOn && hasMethod && (
                    <div className="flex flex-col gap-2" data-meal-method={option.name}>
                      <span className="text-[0.8125rem] font-semibold text-muted-foreground">Method</span>
                      <ol className="flex flex-col gap-2">
                        {methodSteps(method).map((step, i) => (
                          <li key={i} className="flex gap-2.5 text-[0.78125rem] leading-[1.45] text-foreground" data-method-step={i + 1}>
                            <span
                              aria-hidden
                              className="tabular-mono flex size-5 shrink-0 items-center justify-center rounded-full text-[0.75rem] font-bold"
                              style={{ background: 'rgba(var(--glow-rgb), .14)', color: 'var(--primary-text)' }}
                            >
                              {i + 1}
                            </span>
                            <span className="min-w-0">{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {/* Fix 4.5 (ux-sweep) — generateMealPools now only ever writes
                      [cuisine, prepBand] going forward, but a pool persisted before
                      that fix can still carry the old internal 'slot_appropriate'
                      marker and a raw ingredient name as if they were display tags.
                      Defensive filter here too, so an already-onboarded profile
                      stops seeing the leak immediately rather than waiting on its
                      next regenerate. */}
                  {/* And never the app's own bookkeeping (a new meal's first day). */}
                  {!planMovedOn && displayTags(option.tags).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {displayTags(option.tags).map(t => (
                        <span key={t} className="rounded-full bg-[color:var(--surface-raised)] px-2 py-0.5 text-[0.75rem] text-muted-foreground">{t}</span>
                      ))}
                    </div>
                  )}


                  {/* MOVE and REGENERATE, the two changes to the whole meal that are not a swap. Move is hidden
                      when the screen cannot finish the job (no profile, no targets, no pick path), on the same rule
                      the food edits follow: a control that cannot finish is worse than no control. */}
                  {(((moveContext && onMealPickApplied) || dayMove) || !upcoming || (onEatingOut && !isLogged)) && (
                    <div className="flex flex-wrap items-center gap-2" data-meal-sheet-actions>
                      {/* EATING OUT (12 Nov 2026): never on a meal already eaten, which is a record, not a plan. */}
                      {onEatingOut && !isLogged && (
                        <button
                          type="button"
                          onClick={() => { setOutOpen(o => !o); setOutError(null) }}
                          aria-expanded={outOpen}
                          className="flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-[0.75rem] font-medium"
                          style={{ background: 'var(--surface-raised)' }}
                          data-testid="eating-out-open"
                        >
                          <UtensilsCrossed className="size-3.5" aria-hidden /> {EATING_OUT_WORDS.offer}
                        </button>
                      )}
                      {((moveContext && onMealPickApplied) || dayMove) && (
                        <button
                          type="button"
                          onClick={() => { setMoveOpen(prev => !prev); setMoveNote(null) }}
                          className="flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-[0.75rem] font-medium"
                          style={{ background: 'var(--surface-raised)' }}
                          data-testid="meal-move-open"
                        >
                          <ArrowLeftRight className="size-3.5" aria-hidden /> Move
                        </button>
                      )}
                      {/* NOT ON A MEAL ALREADY EATEN (QA walk, 10 Nov 2026): it replaced the plan's dish under the logged
                          one, so the sheet showed one meal's title and another's ingredients, and the day's other meals
                          moved. Move already refuses an eaten meal; this follows it. */}
                      {!upcoming && !isLogged && (
                        <button
                          type="button"
                          onClick={handleRegenerate}
                          disabled={busy}
                          className="flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-[0.75rem] font-medium disabled:opacity-50"
                          style={{ background: 'var(--surface-raised)' }}
                          title="Regenerate this slot's pool"
                          data-meal-regenerate
                        >
                          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />} Regenerate
                        </button>
                      )}
                    </div>
                  )}
                  {outOpen && onEatingOut && !isLogged && (
                    /* HIS RULING: THE APP ASKS how big a night it is. Three answers, each with what it means. */
                    <div className="space-y-2" data-testid="eating-out-sizes">
                      <p className="text-[0.8125rem] font-medium">{EATING_OUT_WORDS.question(slot)}</p>
                      <div className="grid grid-cols-3 gap-2">
                        {EATING_OUT_SIZES.map(size => (
                          <button
                            key={size}
                            type="button"
                            disabled={outSaving !== null}
                            onClick={async () => {
                              setOutSaving(size); setOutError(null)
                              try {
                                const err = await onEatingOut(size)
                                if (err) setOutError(err)
                                else { setOutOpen(false); onToggle() }
                              } finally { setOutSaving(null) }
                            }}
                            className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-xl border border-border px-2 text-center disabled:opacity-60"
                            data-eating-out-size={size}
                          >
                            <span className="text-[0.8125rem] font-semibold">{outSaving === size ? 'Saving…' : EATING_OUT_WORDS.sizeLabel[size]}</span>
                            <span className="text-[0.75rem] leading-tight text-muted-foreground">{EATING_OUT_WORDS.sizeHint[size]}</span>
                          </button>
                        ))}
                      </div>
                      {outError && <p role="alert" className="text-[0.75rem] text-[color:var(--role-warn-text)]" data-testid="eating-out-error">{outError}</p>}
                    </div>
                  )}
                  {moveOpen && ((moveContext && onMealPickApplied) || dayMove) && (
                    <Suspense fallback={null}>
                      <MealMoveSheet
                        ctx={moveContext && onMealPickApplied ? moveContext : null}
                        dayMove={dayMove ? { controller: dayMove, date, slot } : null}
                        onPick={onMealPickApplied}
                        // `() => undo ?? null`, not `undo ?? null`: a function handed
                        // straight to a state setter is CALLED as an updater, which ran
                        // the Undo the instant the swap was written (found by the
                        // driver: nothing saved, and the note still said it had).
                        onDone={(summary, undo) => { setMoveOpen(false); setMoveNote(summary); setMoveUndo(() => undo ?? null) }}
                        onCancel={() => setMoveOpen(false)}
                        onSwapInstead={canSwap ? () => { setMoveOpen(false); setTab('swap') } : undefined}
                      />
                    </Suspense>
                  )}
                  {moveNote && (
                    <div ref={moveNoteRef} className="flex items-center gap-2" data-testid="meal-move-note-row">
                      <p className="min-w-0 flex-1 text-[0.75rem] text-muted-foreground" data-testid="meal-move-note">{moveNote}</p>
                      {moveUndo && (
                        <button
                          type="button"
                          disabled={undoBusy}
                          onClick={async () => {
                            setUndoBusy(true)
                            try {
                              const back = await moveUndo()
                              setMoveNote(back.text)
                              // Put back: nothing left to undo. Refused: the button
                              // stays, and the note says why nothing changed.
                              if (back.ok) setMoveUndo(null)
                            } finally {
                              setUndoBusy(false)
                            }
                          }}
                          className="min-h-[44px] shrink-0 px-2 text-xs font-semibold text-primary"
                          data-testid="meal-move-undo"
                        >
                          {undoBusy ? 'Putting back…' : 'Undo'}
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}

              {tab === 'swap' && canSwap && (<>
                <div className="flex flex-col gap-1" data-meal-swap-list>
                  {longSwapList && (
                    <input
                      type="search"
                      id={`meal-swap-search-${slot}`}
                      data-meal-swap-search
                      value={swapQuery}
                      onChange={e => setSwapQuery(e.target.value)}
                      placeholder={`Search all ${allOtherOptions.length} options`}
                      aria-label={`Search all ${allOtherOptions.length} options`}
                      className="mb-1 min-h-[44px] w-full rounded-xl border border-[color:var(--hairline)] bg-transparent px-3 text-sm"
                    />
                  )}
                  {longSwapList && query && otherOptions.length === 0 && (
                    <p className="px-3 py-2 text-xs text-muted-foreground" data-meal-swap-none>No option matches "{swapQuery.trim()}".</p>
                  )}
                  {otherOptions.map(alt => {
                    const calDelta = Math.round(alt.macros.calories - option.macros.calories)
                    const proteinDelta = Math.round(alt.macros.protein - option.macros.protein)
                    // A MEAL THE DAY'S PICK WILL NOT SERVE CANNOT BE CHOSEN HERE
                    // EITHER (breaksRestriction, set by the same check), so the two
                    // can never disagree; the reason still comes from the check.
                    const checked = checkAlternative(alt)
                    const verdict = !checked.ok || !alt.breaksRestriction ? checked : { ...checked, ok: false }
                    return (
                      <button
                        key={alt.name}
                        type="button"
                        onClick={() => handleChoose(alt.name)}
                        disabled={busy || !verdict.ok}
                        className={`flex min-h-[44px] items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${verdict.ok ? 'hover:bg-[color:var(--surface-raised)]' : 'opacity-60'}`}
                      >
                        <div className="min-w-0">
                          {/* Same fix as the slot name above: two lines, not one
                              clipped one. An alternative you cannot read is one
                              you cannot choose. */}
                          <p className="line-clamp-2 text-xs font-medium">{alt.name}</p>
                          {verdict.ok ? (
                            <p className="tabular-mono text-[0.75rem] text-muted-foreground">{Math.round(alt.macros.calories)} kcal · P {Math.round(alt.macros.protein)}g</p>
                          ) : (
                            <p className="text-[0.75rem] text-[color:var(--role-warn)]">{verdict.message ?? "Clashes with what you've said you avoid"}</p>
                          )}
                        </div>
                        {verdict.ok && (
                          <span className={`tabular-mono shrink-0 text-[0.75rem] ${Math.abs(calDelta) < 20 ? 'text-muted-foreground' : calDelta > 0 ? 'text-[color:var(--role-warn)]' : 'text-primary-text'}`}>
                            {calDelta > 0 ? '+' : ''}{calDelta} kcal, {proteinDelta > 0 ? '+' : ''}{proteinDelta}g P
                          </span>
                        )}
                      </button>
                    )
                  })}
                  {longSwapList && !query && !showAllSwaps && (
                    <button
                      type="button"
                      data-meal-swap-show-all
                      onClick={() => setShowAllSwaps(true)}
                      className="min-h-[44px] rounded-xl px-3 py-2.5 text-left text-xs font-medium text-primary-text"
                    >
                      Show all {allOtherOptions.length} options
                    </button>
                  )}
                  {onFindMore && (
                    <button
                      type="button"
                      disabled={findingMore}
                      onClick={async () => {
                        setFindingMore(true)
                        setFindMoreNote(null)
                        try {
                          const result = await onFindMore(slot)
                          setFindMoreNote(result.error ?? (result.added.length > 0
                            ? `Added ${result.added.length} new option${result.added.length === 1 ? '' : 's'}.`
                            : 'Nothing new fitted your targets.'))
                        } finally {
                          setFindingMore(false)
                        }
                      }}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-dashed border-[color:var(--hairline)] px-3 text-xs text-muted-foreground"
                    >
                      {findingMore ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                      {findingMore ? 'Finding more options…' : 'More options'}
                    </button>
                  )}
                  {findMoreNote && <p className="px-1 text-[0.75rem] text-muted-foreground">{findMoreNote}</p>}
                </div>
                {/* HIS OWN MEALS ARE ADDED ON PROFILE; this is the way there from where he is choosing a meal.
                    UNDER the list, not in it: the list holds dishes, and this is not one
                    (11 Nov 2026). The sheet closes first, so Profile is not opened over an open sheet. */}
                {onOpenMyMeals && (
                  <button
                    type="button"
                    onClick={() => { onToggle(); onOpenMyMeals() }}
                    data-testid="meal-open-my-meals"
                    className="flex min-h-[44px] w-full items-center justify-center px-3 text-xs font-medium text-primary-text"
                  >
                    Add a meal you already eat
                  </button>
                )}
              </>)}

              {blocked && !isLogged && restriction?.message && (
                /* Above the button, not below: it explains why the one under it
                   is greyed out, and a reason that arrives after the action
                   has already been refused is not an explanation.
                   NOT for an eaten meal (item 9) — that gets eatenNote on the row. */
                <p className="flex items-start gap-1.5 rounded-xl bg-[color:var(--role-warn-bg)] px-3 py-2 text-[0.75rem] leading-snug text-[color:var(--role-warn-text)]">
                  <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
                  <span>
                    {restriction.message} {upcoming ? 'Swap it for that day.' : 'Swap it, or regenerate this meal.'}
                  </span>
                </p>
              )}

              {sizedUsual && !isLogged && (
                <p className="text-[0.75rem] text-muted-foreground" data-testid="sized-usual">{sizedUsual}</p>
              )}

              {emptyFreestyle && !isLogged && (
                <p className="text-[0.75rem] text-muted-foreground" data-testid="freestyle-row-note">{FREESTYLE_WORDS.rowNote}</p>
              )}

              {duplicated && (
                /* SAID OUT LOUD, in the number that is wrong. The totals at
                   the top of this screen have been counting this meal more than
                   once; until this said so, the only visible symptom was a day's
                   calories that didn't add up and no row admitting why. Sits
                   above the button, like the restriction banner, because it
                   explains what that button is about to do. */
                <p className="flex items-start gap-1.5 rounded-xl bg-[color:var(--role-warn-bg)] px-3 py-2 text-[0.75rem] leading-snug text-[color:var(--role-warn-text)]">
                  <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
                  <span>
                    Logged {loggedEvents.length} times, so today&apos;s totals are counting {Math.round(loggedKcal)} kcal
                    for it instead of {Math.round(option.macros.calories)}.
                    {' '}Clear {loggedEvents.length === 2 ? 'both' : 'them'} below, then log it once.
                  </span>
                </p>
              )}
            </div>

            {/* THE FOOTER (3b): "I ate this", the row's own log. Logged, it says so and a tap takes it back; a
                meal that clashes with a restriction cannot be logged (the reason is above it). An upcoming day
                has nothing to log. */}
            {!upcoming && (
              <div className="shrink-0 px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3" style={{ borderTop: '1px solid var(--hairline)' }}>
                <button
                  type="button"
                  onClick={handleLogToggle}
                  data-testid="meal-sheet-log"
                  disabled={busy || shownAs !== null || ((blocked || emptyFreestyle) && !circleLogged)}
                  aria-busy={shownAs !== null || undefined}
                  className={`flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[0.9375rem] font-bold disabled:opacity-60 ${!circleLogged && !blocked ? 'glow-mint-box' : ''}`}
                  style={circleLogged
                    ? { background: 'rgba(var(--glow-rgb), .15)', color: 'var(--primary-text)' }
                    : blocked
                      ? { background: 'var(--surface-raised)', color: 'var(--muted-foreground)' }
                      : { background: 'linear-gradient(180deg, color-mix(in oklab, var(--primary) 84%, white) 0%, var(--primary) 55%, var(--primary-2) 100%)', color: 'var(--primary-foreground)' }}
                  data-meal-log
                >
                  <Check className="size-4" strokeWidth={3} aria-hidden />
                  {circleLogged ? (duplicated ? `Clear ${loggedEvents.length} logs` : 'Logged') : 'I ate this'}
                </button>
                {logFailedLine}
                {unlogged && !circleLogged && (
                  <p className="flex items-center justify-center gap-1 text-[0.8125rem] text-muted-foreground" role="status" data-testid="meal-unlog-undo">
                    {SLOT_LABEL[slot]} taken off what you ate ·
                    <button type="button" className="hit-slop-44 font-semibold text-primary-text underline" disabled={busy} onClick={handleRelog} data-testid="meal-unlog-undo-button">
                      Undo
                    </button>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * THE STATUS CIRCLE (3a), 26px: eaten is a filled tick, next a glowing ring, later a faint ring. A shape and a
 * fill, never an opacity, so it reads the same on every theme.
 */
/**
 * A MEAL COOKED FOR HIM ELSEWHERE — Ashley's ruling, 11 Nov 2026: "I dont want it to stop posing the meals, I want it
 * to incorporate the meals into its plan." Drawn in the day's list like any meal, with a quiet label, its numbers and
 * a badge saying where they come from (assumed, or an estimate of a menu he gave). It can be logged as eaten, and on
 * a day he is cooking for himself he picks one of his plan's meals instead, for that day only.
 */
function ElsewhereMealRow({ slot, variant, option, upcoming, expanded, onToggle, loggedEvents, hasOwnMeals, listOwnMeals, onCookMyOwn, onLog, onUnlog, eatingOut }: {
  slot: MealSlotName
  variant: 'upnext' | 'later' | 'eaten'
  option: PoolOption
  upcoming: boolean
  expanded: boolean
  onToggle: () => void
  loggedEvents: MealEventRecord[]
  /** Whether his plan has a meal of its own for this slot at all (cheap: asked on every draw). */
  hasOwnMeals: boolean
  /** Up to six of his plan's meals for this slot that he may eat, checked against his restrictions when he asks. */
  listOwnMeals: () => PoolOption[]
  onCookMyOwn: (name: string) => Promise<boolean | void>
  onLog: (option: PoolOption) => Promise<void>
  onUnlog: (clientIds: string[]) => Promise<boolean>
  /**
   * A MEAL MARKED AS EATING OUT (12 Nov 2026): its size, and the two things he can do to it, a different size or put it
   * back on the plan. Present only on a meal out.
   */
  eatingOut?: { size: EatingOutSize | null; resize: (size: EatingOutSize) => Promise<string | null>; notOut: () => Promise<boolean> }
}) {
  const useShowNumbersFlag = useShowNumbers()
  const [busy, setBusy] = useState(false)
  const [ownMeals, setOwnMeals] = useState<PoolOption[] | null>(null)
  const picking = ownMeals !== null
  const setPicking = (on: boolean) => setOwnMeals(on ? listOwnMeals() : null)
  const [note, setNote] = useState<string | null>(null)
  const state = elsewhereState(option) ?? 'assumed'
  const isLogged = loggedEvents.length > 0
  // WHAT HE ATE, when it is logged (he may have told the coach what was really on the plate), else the meal's own numbers.
  const shown = isLogged
    ? loggedEvents.reduce((sum, e) => ({ kcal: sum.kcal + (e.macros?.kcal ?? 0), protein: sum.protein + (e.macros?.protein ?? 0), carbs: sum.carbs + (e.macros?.carbs ?? 0), fat: sum.fat + (e.macros?.fat ?? 0) }), { kcal: 0, protein: 0, carbs: 0, fat: 0 })
    : { kcal: option.macros.calories, protein: option.macros.protein, carbs: option.macros.carbs, fat: option.macros.fat }
  const name = isLogged && loggedEvents[0]?.mealName ? loggedEvents[0].mealName : option.name
  const soft = variant === 'later' && !upcoming
  const run = async (work: () => Promise<void>) => { setBusy(true); setNote(null); try { await work() } finally { setBusy(false) } }
  return (
    <div data-meal-row={slot} data-variant={variant} data-elsewhere={state} style={{ borderBottom: '1px solid var(--hairline)' }}>
      <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex min-h-[62px] w-full items-center gap-3 py-2.5 text-left">
        {!upcoming && <MealStatus variant={variant} />}
        <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
        <span className="min-w-0 flex-1">
          <span className={`block text-[0.8125rem] ${variant === 'upnext' ? 'font-semibold text-primary-text' : 'text-muted-foreground'}`}>
            {SLOT_LABEL[slot]}{variant === 'upnext' ? ' · next' : ''}{variant === 'eaten' && !upcoming ? ' · eaten' : ''} · <span data-testid="elsewhere-label">{eatingOut ? EATING_OUT_WORDS.label : ELSEWHERE_WORDS.label}</span>
          </span>
          <span data-meal-name={slot} className="mt-0.5 block line-clamp-2 text-[1.0625rem] font-semibold leading-[1.25]" style={{ color: soft ? 'var(--text-tertiary)' : 'var(--foreground)' }}>
            {name}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5 pt-0.5">
          {useShowNumbersFlag && (<span className="flex min-w-[44px] flex-col items-end">
            <span className="flex items-center gap-1.5">
              <KcalSwatch />
              <span data-testid="meal-row-kcal" data-slot={slot} className="tabular-mono text-[1.25rem] font-bold leading-none tracking-[-.02em]" style={{ color: variant === 'eaten' ? 'var(--primary-text)' : soft ? 'var(--text-tertiary)' : 'var(--foreground)' }}>
                {Math.round(shown.kcal).toLocaleString('en-GB')}
              </span>
            </span>
            <span className="mt-1 text-[0.8125rem] font-semibold text-muted-foreground">kcal</span>
          </span>)}
          <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
        </span>
        </span>
        <MealMacros protein={shown.protein} carbs={shown.carbs} fat={shown.fat} className="mt-2" />
        {!isLogged && (
          <span data-testid="elsewhere-badge" className="mt-1.5 inline-block rounded-full border border-border px-2 py-0.5 text-[0.8125rem] font-semibold text-muted-foreground">
            {eatingOut ? EATING_OUT_WORDS.badge : state === 'assumed' ? ELSEWHERE_WORDS.assumedBadge : ELSEWHERE_WORDS.estimateBadge}
          </span>
        )}
        </span>
      </button>
      {expanded && (
        <div className="space-y-2.5 pb-3 pl-[38px]" data-testid="elsewhere-panel">
          <p className="text-[0.75rem] leading-snug text-muted-foreground" data-testid="elsewhere-note">
            {eatingOut ? EATING_OUT_WORDS.note(eatingOut.size ?? 'normal', Math.round(option.macros.calories), slot) : state === 'assumed' ? ELSEWHERE_WORDS.assumedNote(slot) : ELSEWHERE_WORDS.estimateNote}
          </p>
          {state === 'estimate' && option.ingredients.length > 0 && (
            <ul className="space-y-0.5 text-[0.75rem] text-muted-foreground" data-testid="elsewhere-foods">
              {option.ingredients.map((ing, i) => <li key={i}>{displayIngredient(ing)}</li>)}
            </ul>
          )}
          {!upcoming && (
            isLogged ? (
              <Button variant="outline" disabled={busy} className="min-h-[44px] w-full" data-testid="elsewhere-unlog"
                onClick={() => void run(async () => { const ok = await onUnlog(loggedEvents.map(e => e.clientId)); if (ok) setNote('Taken off.') })}>
                Logged. Take it off
              </Button>
            ) : (
              <Button disabled={busy} className="min-h-[44px] w-full" data-testid="elsewhere-log" onClick={() => void run(() => onLog(option))}>
                I ate this
              </Button>
            )
          )}
          {eatingOut && !isLogged && (
            <div className="space-y-2" data-testid="eating-out-change">
              <div className="grid grid-cols-3 gap-2" role="group" aria-label={EATING_OUT_WORDS.question(slot)}>
                {EATING_OUT_SIZES.map(size => (
                  <button key={size} type="button" disabled={busy} aria-pressed={eatingOut.size === size} data-eating-out-size={size}
                    onClick={() => void run(async () => { if (eatingOut.size === size) return; const err = await eatingOut.resize(size); if (err) setNote(err) })}
                    className={`min-h-[44px] rounded-xl border px-2 text-[0.8125rem] font-semibold ${eatingOut.size === size ? 'border-primary text-primary-text' : 'border-border text-muted-foreground'}`}>
                    {EATING_OUT_WORDS.sizeLabel[size]}
                  </button>
                ))}
              </div>
              <Button variant="outline" disabled={busy} className="min-h-[44px] w-full" data-testid="eating-out-clear"
                onClick={() => void run(async () => { const ok = await eatingOut.notOut(); if (!ok) setNote(EATING_OUT_WORDS.notSaved) })}>
                {EATING_OUT_WORDS.notOut}
              </Button>
            </div>
          )}
          {!eatingOut && !isLogged && hasOwnMeals && (
            picking ? (
              <div className="space-y-1.5" data-testid="elsewhere-own-list">
                <p className="text-[0.75rem] text-muted-foreground">{ELSEWHERE_WORDS.ownPrompt(upcoming)}</p>
                {(ownMeals ?? []).length === 0 && <p className="text-[0.75rem] text-muted-foreground" data-testid="elsewhere-own-none">{ELSEWHERE_WORDS.ownNone}</p>}
                {(ownMeals ?? []).map(o => (
                  <button key={o.name} type="button" disabled={busy} data-elsewhere-own={o.name}
                    onClick={() => void run(async () => { const ok = await onCookMyOwn(o.name); if (ok === false) setNote(ELSEWHERE_WORDS.ownNotSaved); else setPicking(false) })}
                    className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border border-border px-3 text-left text-[0.8125rem]">
                    <span className="min-w-0 flex-1 truncate">{o.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">{Math.round(o.macros.calories)} kcal</span>
                  </button>
                ))}
                <button type="button" className="min-h-[44px] text-[0.8125rem] font-medium text-muted-foreground" onClick={() => setPicking(false)}>Cancel</button>
              </div>
            ) : (
              <button type="button" disabled={busy} className="min-h-[44px] text-[0.8125rem] font-medium text-primary-text" data-testid="elsewhere-own" onClick={() => { setPicking(true); setNote(null) }}>
                {ELSEWHERE_WORDS.ownOffer(upcoming)}
              </button>
            )
          )}
          {note && <p role="status" className="text-[0.75rem] text-muted-foreground" data-testid="elsewhere-row-note">{note}</p>}
        </div>
      )}
    </div>
  )
}

function MealStatus({ variant }: { variant: 'upnext' | 'later' | 'eaten' }) {
  if (variant === 'eaten') {
    return (
      <span aria-hidden data-meal-status="eaten" className="flex size-[26px] shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}>
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    )
  }
  return variant === 'upnext'
    ? <span aria-hidden data-meal-status="upnext" className="size-[26px] shrink-0 rounded-full" style={{ border: '2px solid var(--primary)', boxShadow: '0 0 calc(10px * var(--glow-strength, 1)) rgba(var(--glow-rgb), .45)' }} />
    : <span aria-hidden data-meal-status="later" className="size-[26px] shrink-0 rounded-full" style={{ border: '2px solid color-mix(in srgb, var(--foreground) 55%, transparent)' }} />
}

/**
 * "P 42g  C 72g  F 18g" (3a): each letter in its macro's colour, the numbers in one soft ink, tabular. The recipe
 * sheet's header only since 11 Nov 2026: the rows draw M2's split bar and legend (NutritionRings' MealMacros), which
 * names each macro in words; the sheet's header keeps the compact form the 3b sheet was drawn with.
 */
function MacroLine({ protein, carbs, fat, className }: { protein: number; carbs: number; fat: number; className?: string }) {
  const parts: [string, number, string][] = [
    ['P', protein, 'color-mix(in srgb, var(--chart-2) 65%, var(--foreground))'],
    // Carbs' amber is mixed with the ink further than protein's violet: on a light canvas the bare amber is too faint
    // to read as a letter, and on a dark one this still reads amber.
    ['C', carbs, 'color-mix(in srgb, var(--chart-4) 70%, var(--foreground))'],
    ['F', fat, 'var(--text-tertiary)'],
  ]
  return (
    <span className={`flex items-baseline gap-3 ${className ?? ''}`} data-meal-macros>
      {parts.map(([letter, grams, color]) => (
        <span key={letter} className="flex items-baseline gap-1 whitespace-nowrap">
          <span className="text-[0.75rem] font-semibold tracking-[.04em]" style={{ color }}>{letter}</span>
          <span className="text-[0.75rem] font-medium tabular-nums tracking-[-.01em]" style={{ color: 'color-mix(in srgb, var(--foreground) 60%, var(--text-tertiary))' }}>{Math.round(grams)}g</span>
        </span>
      ))}
    </span>
  )
}

/**
 * STAPLES, SAID WHERE IT HAPPENS (his 13 Nov 2026 strategy, slice 4c). The day's search resizes a dish before it picks
 * a different one; when the dish is one of his own and today's size is not the one he wrote (more than 3% either way),
 * the meal says so once. Read off the pool's own copy by name, so nothing new is stored.
 */
export function sizedUsualLine(shown: PoolOption | null | undefined, pool: PoolOption[]): string | null {
  if (!shown) return null
  const base = pool.find(o => o.name === shown.name)
  if (!base || !isFamiliarOption(base) || !(base.macros.calories > 0)) return null
  const ratio = shown.macros.calories / base.macros.calories
  return Math.abs(ratio - 1) > 0.03 ? "Your usual, sized to today's targets." : null
}
