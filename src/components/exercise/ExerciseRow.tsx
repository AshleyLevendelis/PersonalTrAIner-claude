import { extraSetsLine } from '@/lib/coach-voice'
import { useCallback, useEffect, useState } from 'react'
import { TesterReportMenuItem } from '@/components/TesterButtons'
import { domingCue } from '@/lib/pregnancy-rules'
import { TOUR_OPENS, setTourExercise, useTourStage } from '@/lib/tour-stage'
import { isMovementPrepRow } from '@/lib/session-duration'
import { Button } from '@/components/ui/button'
import { menuUndoFor, requestMenuUndo, useLastScreenEdit } from '@/lib/screen-edit-undo'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { ArrowDown, ArrowRightLeft, ArrowUp, Ban, BookOpen, History, Info, MoreVertical, SlidersHorizontal, Trash2, RotateCcw } from 'lucide-react'
import { useActiveSession } from '@/hooks/useActiveSession'
import { WrongExerciseSheet, type MoveUndo } from './WrongExerciseSheet'
import { getExerciseEntry, getExerciseId } from '@/lib/exercise-db'
import { formatRampSets, prescribedDose, formatCompletedSummary, setProgress, rowKey } from '@/lib/session-derive'
import { LoadChip, TempoChip, loadSourceLabel, type LoadSource } from './LoadChip'
import { ExerciseLine } from './ExerciseLine'
import { LoadBadgeView, SetBar } from './ExerciseBar'
import { exerciseLoadBadge } from '@/lib/exercise-week'
import { liftFastCue } from '@/lib/older-beginner'
import { easyAskQuestion, type EasyAsk } from '@/lib/progression-engine'
import { easyAskButton } from '@/lib/easy-ask'
import { isExternallyLoaded, isUnverifiedLoadSource, splitLoadDisplay, unloadedLoadLabel } from '@/lib/load-prescription'
import { AssistanceChip } from './AssistanceChip'
import { AddedLoadChip } from './AddedLoadChip'
import { CalibrationCue } from './CalibrationCue'
import { rampCueFor } from '@/lib/calibration-ramp'
import { SetGrid, type SetGridProps } from './SetGrid'
import type { Exercise, ExerciseSetLog } from '@/lib/types'
import type { BodyweightAllowance } from '@/lib/bodyweight-progression'

// ---------------------------------------------------------------------------
// The repeated unit for the today view's exercise list (LAYOUT-DESIGN.md
// §1.6): name + count badge, ramp strip (safety-critical, never
// collapsible), load chip + provenance, an optional calibration cue, then
// the set grid. Collapsed by default (controlled from TodayPanel's
// ExerciseList, which knows the whole day's completion state and picks the
// first incomplete exercise to auto-expand — a single row can't know that
// on its own). Swap/ban now live behind the row's `⋯` overflow menu
// (LAYOUT-DESIGN.md §4.1) instead of two always-visible icons.
// ---------------------------------------------------------------------------

export interface ExerciseRowProps {
  ex: Exercise
  dayName: string
  supersetLabel?: string
  loadSource: LoadSource | undefined
  progressionNote?: { note: string; didProgress: boolean; assistKg?: number; /** Reps first: the reps on every set that move the weight. */ promise?: number; bodyweight?: { kind: string; offerKg?: number; fromKg?: number } }
  /**
   * A BODYWEIGHT LIFT COUNTED IN REPS (bodyweight-progression.ts, 4 Dec 2026): what opens added weight to him, for the
   * effort words and the next-set line. Null or absent on every other row.
   */
  bodyweightLift?: { allowance: BodyweightAllowance | null; belted: boolean; addedKg?: number | null } | null
  /** Takes the offered added weight for TODAY only: the row then carries it, and the box logs it as added weight. */
  onAcceptAddedOffer?: (kg: number) => void
  /** The offer was taken today: the line says so instead of offering again. */
  addedOfferTaken?: boolean
  /** THE LIFT LOOKED CLEARLY TOO EASY (his playbook, 19 Dec 2026): the card asks which of two steps to take today. */
  easyAsk?: EasyAsk
  /** The step he picked today, if any (its weight). */
  easyStepPicked?: number
  onPickEasyStep?: (kg: number) => void
  showCalibrationCue?: boolean
  /**
   * Week 1 with nothing verified yet.
   *
   * SEPARATE FROM showCalibrationCue, which is true for exactly ONE row per
   * session (the anchor session-derive picks). The chip's wording has to be
   * the same on every row of the week or the session reads as if some lifts
   * were prescribed and others estimated.
   */
  isCalibrationWeek?: boolean
  /** Ask how the lift felt once its sets are done (his ruling, 11 Nov 2026, "One tap per lift"). */
  askEffort?: boolean
  /**
   * THE ROW THE APP TOUR POINTS AT (22 Nov 2026, tour-stage.ts): the session's main lift. Its menu opens for the
   * tour's menu stop, the effort question shows for its effort stop, and its name is what the About stops open.
   */
  tourAnchor?: boolean
  /** The first session back after a break, with eased weights: the boxes ignore last time's numbers (layoff.ts). */
  easedForBreak?: boolean
  /** No weight goes up by itself today (SetGrid noHeavierToday). */
  noHeavierToday?: boolean
  onOpenPlateCalc: (weightKg: number, barKg?: number) => void
  onSwap: () => void
  onBan: () => void | Promise<void>
  banBusy: boolean
  onSetCompleted?: SetGridProps['onSetCompleted']
  /** The build-up rows this lift draws, told to the panel (L3): the warm-up chip's minutes count them. Keep it stable. */
  onBuildUpDrawn?: (exerciseName: string, rows: number) => void
  expanded: boolean
  onToggleExpanded: () => void
  onOpenHistory?: (exerciseId: string, exerciseName: string) => void
  /** Opens the technique panel — see ExerciseDetailDialog. */
  onOpenDetail?: (exerciseName: string) => void
  /** Take this one out of the session — opens the drop-or-swap sheet (Ashley's ruling, 11 Sep 2026). */
  onRemove?: () => void
  /** The remove item's words: "Delete this session" on the last exercise of a session he added (5 Dec 2026). */
  removeLabel?: string
  /** Change its sets or reps, today or for the block (advise, then allow, item 12). */
  onChangeDose?: () => void
  /** Reorder within the session. Disabled at the ends, where there is nowhere to go. */
  onMove?: (direction: -1 | 1) => void
  canMoveUp?: boolean
  canMoveDown?: boolean
  /** Passed straight through to SetGrid, which needs it to judge a typed weight — see set-plausibility.ts. */
  profile?: SetGridProps['profile']
  /** Its place in today's session, printed "01" on the collapsed line (design handoff 2c). */
  index?: number
  /** "Main lift", "Primer", "Finisher", "Accessory" — the open card's eyebrow and the collapsed line's (2a). */
  sectionLabel?: string
  /** The first exercise with sets still to do: the open card says "now" and its circle glows. */
  isCurrent?: boolean
}

export function ExerciseRow({
  tourAnchor = false,
  ex,
  dayName,
  supersetLabel,
  loadSource,
  progressionNote,
  easyAsk,
  easyStepPicked,
  onPickEasyStep,
  bodyweightLift = null,
  onAcceptAddedOffer,
  addedOfferTaken = false,
  showCalibrationCue,
  isCalibrationWeek,
  askEffort,
  easedForBreak = false,
  noHeavierToday = false,
  onOpenPlateCalc,
  onSwap,
  onBan,
  banBusy,
  onSetCompleted,
  onBuildUpDrawn,
  expanded,
  onToggleExpanded,
  onOpenHistory,
  onOpenDetail,
  onRemove,
  removeLabel,
  onChangeDose,
  onMove,
  canMoveUp,
  canMoveDown,
  profile,
  index,
  sectionLabel,
  isCurrent = false,
}: ExerciseRowProps) {
  const { logs, setsFor, requestedSetFocus, clearSetFocusRequest, date } = useActiveSession()
  const [wrongOpen, setWrongOpen] = useState(false)
  const [moveUndo, setMoveUndo] = useState<MoveUndo | null>(null)
  const exerciseId = ex.id ?? getExerciseId(ex.name)
  const loggedSets = setsFor(exerciseId, ex.name)
  const completedSets = loggedSets.length
  const allSetsLogged = completedSets >= ex.sets
  // ONE DERIVATION, READ TWICE — the track here and the group headers in
  // SetGrid. Counting in both places is how two parts of one card end up
  // disagreeing about how far through the lifter is.
  const ramp = formatRampSets(ex)
  const rampProgress = setProgress(
    logs, exerciseId, ex.name,
    ramp && ramp.kind !== 'stale' ? ramp.sets.length : 0,
    ex.sets,
  )
  // DOES THIS MOVEMENT CARRY EXTERNAL LOAD AT ALL — the same predicate
  // SetGrid already uses for its weight column, read from the catalogue rather
  // than inferred from a null weight, because "no number yet" and "no number
  // ever" are different things and only one of them is worth saying.
  // THE SEARCH IS OVER ONCE ITS WORKING SETS ARE LOGGED (the QA walker, 11 Dec 2026): a done testing-week squat still
  // said "Find your weight this week… START HERE · Set 1 · start at ~70kg" under three logged sets. The header, the
  // "start here" label and the start hint describe set 1 of a search, so they go once every working set is in.
  const findingWeight = !!isCalibrationWeek && rampProgress.workingDone < ex.sets
  // THE CUE NAMES THE ROWS ON SCREEN (L3): the grid tells the row how many build-up rows it draws once set 1 is typed.
  const [drawnRamp, setDrawnRamp] = useState<{ rows: number; fromBar: boolean } | null>(null)
  const onDrawn = useCallback((d: { rows: number; fromBar: boolean }) => {
    setDrawnRamp(prev => (prev && prev.rows === d.rows && prev.fromBar === d.fromBar ? prev : d))
    onBuildUpDrawn?.(ex.name, d.rows)
  }, [ex.name, onBuildUpDrawn])
  const rampCue = rampCueFor(ex, drawnRamp)
  const catalogEntry = getExerciseEntry(ex.name)
  const carriesExternalLoad = catalogEntry ? isExternallyLoaded(catalogEntry) : true
  const hasLoadStatement = ex.suggested_load_kg != null || ex.suggested_assistance_kg != null || ex.suggested_added_load_kg != null
  // "Bodyweight" or "Band" — the word this movement's own equipment earns.
  const unloadedLabel = catalogEntry && !hasLoadStatement ? unloadedLoadLabel(catalogEntry) : null
  const [explainedLoadChip, setExplainedLoadChip] = useState(false)
  const [explainedPick, setExplainedPick] = useState(false)

  // A TAP ON THE FINISHED REST ("Rest done · Set 3") comes from a different subtree, so it is asked for through the
  // session: open this lift, bring that set to the middle of the screen, and put the focus on its tick. Not in the
  // weight box: the numbers are already filled in, and the keyboard would cover the set he came for. (Until 22 Dec 2026
  // it looked the box up by an id the grid had stopped using, so the tap opened the lift and went nowhere.)
  useEffect(() => {
    if (!requestedSetFocus || requestedSetFocus.exerciseName !== ex.name) return
    if (!expanded) {
      onToggleExpanded()
      return
    }
    const raf = requestAnimationFrame(() => {
      const { setNumber, warmup } = requestedSetFocus
      const key = setNumber == null ? null : rowKey({ kind: warmup ? 'warmup' : 'working', setNumber })
      const card = document.querySelector<HTMLElement>(`[data-exercise-id="${CSS.escape(exerciseId)}"]`)
      const tick = (key && document.getElementById(`setgrid-reps-${exerciseId}-${key}`)?.closest('[data-testid$="-row"]')?.querySelector<HTMLElement>('[data-set-tick]'))
        || card?.querySelector<HTMLElement>('[data-next-set]')
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ;(tick ?? card)?.scrollIntoView({ block: 'center', behavior: still ? 'instant' : 'smooth' })
      tick?.focus({ preventScroll: true })
      clearSetFocusRequest()
    })
    return () => cancelAnimationFrame(raf)
  }, [requestedSetFocus, expanded, ex.name, exerciseId, onToggleExpanded, clearSetFocusRequest])

  // "Is this number still a guess?" — true for both unverified states.
  // undefined is excluded deliberately: that means bodyweight, where there is
  // no load to be unsure about (isUnverifiedLoadSource treats undefined as
  // unverified for legacy JSONB rows, which is the opposite of what a
  // bodyweight row means here).
  const loadIsUnverified = loadSource != null && isUnverifiedLoadSource(loadSource)



  // THE RAMP'S FOLD, remembered per exercise for the session (2a): her own
  // choice, once she has made one (the grid opens it while a build-up row is
  // still to do). Kept outside the component, because the Exercise tab is not
  // kept mounted across a trip to Home.
  const rampKey = `${date}:${exerciseId}`
  const [rampChoice, setRampChoice] = useState<boolean | undefined>(() => rampFoldChoice.get(rampKey))
  useEffect(() => { setRampChoice(rampFoldChoice.get(rampKey)) }, [rampKey])
  const tourStage = useTourStage()
  // The anchor row says its name while it is the anchor, for the tour's About stops (ExerciseTab opens the sheet).
  useEffect(() => {
    if (!tourAnchor) return
    setTourExercise(ex.name)
    return () => setTourExercise(null)
  }, [tourAnchor, ex.name])
  const toggleRamp = (open: boolean) => { rampFoldChoice.set(rampKey, open); setRampChoice(open) }

  const menu = (
    <ExerciseMenu
      ex={ex}
      onOpenDetail={onOpenDetail}
      onOpenHistory={onOpenHistory ? () => onOpenHistory(exerciseId, ex.name) : undefined}
      onSwap={onSwap}
      onMove={onMove}
      canMoveUp={canMoveUp}
      canMoveDown={canMoveDown}
      onRemove={onRemove}
      removeLabel={removeLabel}
      onChangeDose={onChangeDose}
      onBan={onBan}
      banBusy={banBusy}
      tourOpen={tourAnchor && tourStage === TOUR_OPENS.exerciseMenu}
      anchor={tourAnchor}
      onWrongExercise={loggedSets.length > 0 ? () => setWrongOpen(true) : undefined}
    />
  )
  // THE MOVE'S SHEET AND ITS UNDO LINE (24 Nov 2026), drawn on this row in either layout.
  const wrongExercise = (
    <>
      <WrongExerciseSheet open={wrongOpen} onOpenChange={setWrongOpen} exerciseId={exerciseId} exerciseName={ex.name} onMoved={setMoveUndo} />
      {moveUndo && (
        <div className="flex items-center justify-between gap-2 px-1 pt-1.5 text-xs text-text-secondary" data-testid="wrong-exercise-moved">
          <span>{moveUndo.line}</span>
          <button type="button" className="min-h-[44px] px-2 font-semibold text-primary-text" onClick={() => { moveUndo.undo(); setMoveUndo(null) }}>Undo</button>
        </div>
      )}
    </>
  )

  // THE LOAD, IN THE PLAN'S OWN UNIT ("72.5 kg", "14 kg per hand"): the string
  // formatLoad wrote, split rather than re-derived, so a per-hand number never
  // reads as a total. Bodyweight says so rather than saying nothing.
  const loadParts = ex.suggested_load ? splitLoadDisplay(ex.suggested_load) : null
  const loadText = ex.suggested_load_kg != null
    ? `${loadParts?.value ?? ex.suggested_load_kg} ${loadParts?.unit ?? 'kg'}`
    : ex.suggested_assistance_kg != null ? `${ex.suggested_assistance_kg} kg assist`
    : ex.suggested_added_load_kg != null ? `+${ex.suggested_added_load_kg} kg` : null

  const loadBadge = exerciseLoadBadge(ex, unloadedLabel)

  if (!expanded) {
    // Collapsed: the shared line (also the peek's), a status circle, and the
    // same ⋮ as the open card — every change to an exercise lives in it (her
    // 14 Sep ruling), so it is on every row, not only the open one.
    return (
      <div data-exercise-name={ex.name} data-exercise-id={exerciseId} data-exercise-now={isCurrent ? '' : undefined} data-movement-prep={isMovementPrepRow(ex) ? '' : undefined} className={allSetsLogged ? 'opacity-80' : undefined}>
        <ExerciseLine
          ex={ex}
          supersetLabel={supersetLabel}
          loadSource={loadSource}
          expanded={false}
          onToggleExpanded={onToggleExpanded}
          allSetsLogged={allSetsLogged}
          loggedSummary={formatCompletedSummary(loggedSets)}
          index={index}
          // WORKING sets, the same count as the track: a ramp set logged is
          // not a set of the exercise done.
          setsDone={rampProgress.workingDone}
          rampDone={rampProgress.rampDone}
          progressing={progressionNote?.didProgress}
          eyebrow={sectionLabel && sectionLabel !== 'Accessory' ? sectionLabel : undefined}
          trailing={menu}
        />
        {wrongExercise}
      </div>
    )
  }

  // THE OPEN CARD (tab polish, Exercise 2a, 31 Oct 2026): a mint-edged card,
  // its header saying what the lift is and what is prescribed, one continuous
  // track (violet build-up, a gap, mint work), the folded ramp, the sets, and
  // "+ Add set". overflow-CLIP, not hidden (L27): a clipped box cannot be
  // scrolled sideways by the ⋮'s 44px tap area.
  const eyebrow = sectionLabel && sectionLabel !== 'Accessory' ? sectionLabel : null
  const state = allSetsLogged ? 'done' : isCurrent ? 'now' : null
  return (
    <div
      data-exercise-name={ex.name}
      // THE LIFT SHE IS ON: the running button logs THIS card's next set when it is open (nextSetTick).
      data-exercise-now={isCurrent ? '' : undefined}
      // Movement prep is a warm-up, never a working set (the counts' rule, isMovementPrepRow): said on the card so a
      // check that ticks "a working set" can find one without guessing.
      data-movement-prep={isMovementPrepRow(ex) ? '' : undefined}
      data-exercise-open
      className="relative overflow-clip rounded-[20px] px-3.5 pb-2 pt-3.5"
      style={{ background: 'var(--surface-raised)', border: '1px solid rgba(var(--glow-rgb), .40)' }}
    >
      {/* THE OPEN CARD'S HEAD (Exercise Week X1b, 12 Nov 2026): "Now" (or its tag), the name, sets × reps and rest,
          the load on the right with its blue swatch and unit, the ⋮ — then the set bar. */}
      <div className="flex items-start gap-2.5">
        <div className="min-w-0 flex-1">
          {(eyebrow || state) && (
            <p className="text-[0.65625rem] font-semibold uppercase tracking-[.12em] text-primary-text" data-testid="exercise-eyebrow">
              {[eyebrow, state].filter(Boolean).join(' · ')}
            </p>
          )}
          <ExerciseLine
            ex={ex}
            supersetLabel={supersetLabel}
            loadSource={loadSource}
            expanded
            onToggleExpanded={onToggleExpanded}
            allSetsLogged={allSetsLogged}
          />
          {/* WHAT IS PRESCRIBED: sets × reps · rest. Rest as visible TEXT, not only a prop into the grid
              (one-day-one-look §4b): it is what he reads before he has trained. The load is on the right. */}
          <p className="mt-0.5 text-[0.8125rem] text-text-tertiary" data-testid="exercise-meta">
            <span className="tabular-mono">{prescribedDose(ex)}</span>
            {extraSetsLine(rampProgress.workingDone, ex.sets) && (
              <> · <span className="tabular-mono text-foreground" data-testid="extra-sets">{extraSetsLine(rampProgress.workingDone, ex.sets)}</span></>
            )}
            {ex.rest && <> · rest <span className="tabular-mono">{ex.rest === 'alternate' ? 'alternate — no rest between' : ex.rest}</span></>}
          </p>
        </div>
        {loadBadge && <div className="pt-0.5"><LoadBadgeView badge={loadBadge} valueTestId={loadText ? 'exercise-load' : unloadedLabel ? 'bodyweight-load' : undefined} /></div>}
        <div className="-mr-1.5 shrink-0">{menu}</div>
      </div>
      {wrongExercise}

      {/* ONE CONTINUOUS SET BAR, WARM-UPS THEN WORKING. Violet is the build-up, mint the work, the space between them
          the only separator needed. The counts are said for a screen reader; the segments say them to the eye. */}
      {(rampProgress.rampTotal > 0 || rampProgress.workingTotal > 0) && (
        <div className="mt-3" data-testid="set-progress-track">
          <SetBar rampTotal={rampProgress.rampTotal} rampDone={rampProgress.rampDone} workingTotal={ex.sets} workingDone={rampProgress.workingDone} />
          <span className="sr-only">
            {rampProgress.rampTotal > 0 && <span data-testid="ramp-counter">Warm-up {rampProgress.rampDone}/{rampProgress.rampTotal} </span>}
            <span data-testid="working-counter">{extraSetsLine(rampProgress.workingDone, ex.sets) ? `Working: ${extraSetsLine(rampProgress.workingDone, ex.sets)}` : `Working ${rampProgress.workingDone}/${rampProgress.workingTotal}`}</span>
          </span>
        </div>
      )}

      {/* WHY THIS NUMBER, AND WHERE IT CAME FROM — the chips that explain the
          load (start here / from your last session / per side), the tempo,
          the calibration cue and "why this exercise". Kept, quiet, under the
          track: the design draws none, and none of them may be lost. */}
      <div className="mt-2 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {ex.suggested_load_kg != null && loadSourceLabel(loadSource, findingWeight) && (
            <span className="text-[0.625rem] uppercase tracking-[.1em] text-muted-foreground">{loadSourceLabel(loadSource, findingWeight)}</span>
          )}
          <TempoChip ex={ex} />
          {/* From 60, on her main strength lifts: up with intent, down under control (older-beginner.ts liftFastCue). */}
          {liftFastCue(profile, ex) && (
            <span className="inline-flex items-center rounded border border-foreground/25 bg-foreground/5 px-1 py-0 text-[0.625rem] font-medium leading-4 text-foreground/90" data-testid="lift-fast-cue">{liftFastCue(profile, ex)}</span>
          )}
          {/* While pregnant, on face-down and push-up work (pregnancy-rules.ts domingCue, 22 Nov 2026). */}
          {domingCue(profile, ex) && (
            <span className="inline-flex items-center rounded border border-foreground/25 bg-foreground/5 px-1 py-0 text-[0.625rem] font-medium leading-4 text-foreground/90" data-testid="doming-cue">{domingCue(profile, ex)}</span>
          )}
          {ex.suggested_added_load_kg != null ? (
            <AddedLoadChip ex={ex} />
          ) : ex.suggested_assistance_kg != null ? (
            <AssistanceChip ex={ex} />
          ) : (
            <LoadChip
              ex={ex}
              source={loadSource}
              explained={explainedLoadChip}
              onToggleExplain={() => setExplainedLoadChip(v => !v)}
              progressionNote={progressionNote}
              calibration={findingWeight}
            />
          )}
        </div>
        {/* THE NEXT STEP ON A BODYWEIGHT LIFT, FROM HIS LOG (4 Dec 2026): LoadChip draws its note only beside a weight,
            and AddedLoadChip never drew one, so a chin-up's line had nowhere to go. An added load is OFFERED (his 1 Sep
            rule), one tap, today only. */}
        {/* ...AND THE HELP HELD ON AN ASSISTED ONE (22 Dec 2026): the chip changes, so the line says why. */}
        {progressionNote?.assistKg != null && (
          <p className="text-[0.6875rem] italic leading-snug text-muted-foreground" data-testid="assistance-note">{progressionNote.note}</p>
        )}
        {progressionNote && (progressionNote.bodyweight || ex.suggested_added_load_kg != null) && (
          <div className="flex flex-col gap-1" data-testid="bodyweight-next-step" data-kind={progressionNote.bodyweight?.kind ?? 'added'}>
            <span className={`text-[0.625rem] italic ${progressionNote.didProgress ? 'text-primary-text' : 'text-muted-foreground/80'}`}>
              {addedOfferTaken ? `+${progressionNote.bodyweight?.offerKg ?? ''} kg for today: log the reps you get, and the next step is offered from there.` : progressionNote.note}
            </span>
            {progressionNote.bodyweight?.kind === 'add_load' && progressionNote.bodyweight.offerKg != null && onAcceptAddedOffer && !addedOfferTaken && (
              <button
                type="button"
                data-testid="accept-added-offer"
                onClick={() => onAcceptAddedOffer(progressionNote.bodyweight!.offerKg!)}
                className="self-start min-h-11 rounded-full border border-primary px-3 text-[0.75rem] font-medium text-primary-text"
              >
                Add {progressionNote.bodyweight.offerKg - (progressionNote.bodyweight.fromKg ?? 0)} kg today
              </button>
            )}
          </div>
        )}
        {/* THE QUESTION (his playbook, 19 Dec 2026): a lift that looked clearly too easy asks which step to take today,
            one normal step or two, both inside one session's cap. Gone once a working set is logged. */}
        {easyAsk && onPickEasyStep && rampProgress.workingDone === 0 && (
          <div className="flex flex-col gap-1" data-testid="easy-ask">
            <span className="text-[0.75rem] text-foreground" data-testid="easy-ask-question">{easyAskQuestion(easyAsk)}</span>
            <div className="flex gap-2">
              {[{ kg: easyAsk.smallKg, step: easyAsk.smallStepKg }, { kg: easyAsk.largeKg, step: easyAsk.largeStepKg }].map(o => {
                const chosen = easyStepPicked != null ? Math.abs(easyStepPicked - o.kg) < 1e-9 : Math.abs((ex.suggested_load_kg ?? 0) - o.kg) < 1e-9
                return (
                  <button
                    key={o.kg}
                    type="button"
                    data-testid="easy-ask-option"
                    data-kg={o.kg}
                    aria-pressed={chosen}
                    onClick={() => onPickEasyStep(o.kg)}
                    className={`min-h-11 rounded-full border px-3 text-[0.75rem] font-medium ${chosen ? 'border-primary bg-primary/15 text-primary-text' : 'border-border text-foreground'}`}
                  >
                    {easyAskButton(o.step, o.kg, easyAsk.perHand)}
                  </button>
                )
              })}
            </div>
          </div>
        )}
        {/* THE CALIBRATION RAMP'S CUE (calibration-ramp.ts) on its main lift until set 1 is in; else the testing week's. */}
        {rampCue && rampProgress.workingDone === 0
          ? <CalibrationCue hasLoad text={rampCue} />
          : showCalibrationCue && findingWeight && <CalibrationCue hasLoad={ex.suggested_load_kg != null} atStatedLimit={ex.load_hold === 'stated_limit'} />}
        {ex.selection_note && (
          <div>
            <button
              type="button"
              onClick={() => setExplainedPick(v => !v)}
              aria-label="Why this exercise"
              className="inline-flex items-center gap-1 text-muted-foreground/60 hover:text-muted-foreground"
            >
              <Info className="size-2.5" />
              <span className="text-[0.5625rem] italic">why this exercise</span>
            </button>
            {explainedPick && (
              <p className="mt-0.5 text-[0.625rem] text-muted-foreground/80 italic max-w-xs">{ex.selection_note}</p>
            )}
          </div>
        )}
      </div>

      <div className="mt-1">
        <SetGrid
          exerciseName={ex.name}
          exerciseId={exerciseId}
          totalSets={ex.sets}
          prescribedReps={ex.reps}
          prescriptionType={ex.prescription_type}
          restTime={ex.rest}
          insideSuperset={!!supersetLabel}
          tier={ex.tier}
          // AN ADDED LOAD FILLS THE BOX (4 Dec 2026): on a lift that takes one, the box means added weight
          // (SetGrid takesAddedLoad), so its figure is the one the chip shows. A blank tick had logged bodyweight.
          suggestedLoadKg={ex.suggested_load_kg ?? ex.suggested_added_load_kg ?? null}
          bodyweightLift={bodyweightLift}
          loadUnitLabel={loadParts?.unit}
          perSetLoadKg={ex.per_set_load?.map(s => s.load_kg)}
          loadIsEstimate={loadIsUnverified}
          // Derived ONCE, above, and passed down: formatRampSets is the one
          // place percentages become kilos.
          rampSets={ramp && ramp.kind !== 'stale' ? ramp.sets.map(r => ({ setNumber: r.setNumber, kg: 'kg' in r ? r.kg : undefined, reps: r.reps, percent: 'percent' in r ? r.percent : undefined })) : undefined}
          rampKind={ramp?.kind}
          onBuildUpDrawn={onDrawn}
          calibration={isCalibrationWeek}
          askEffort={askEffort}
          tourEffortPreview={tourAnchor && tourStage === TOUR_OPENS.effort}
          ignoreLastTime={easedForBreak}
          noHeavierToday={noHeavierToday}
          repsPromise={progressionNote?.promise}
          profile={profile}
          // THE PLATE BUTTON LIVES IN EACH WEIGHT BOX (2a), and only on a
          // movement with plates: the "Plate calculator" link left the footer.
          onOpenPlateCalc={(carriesExternalLoad || hasLoadStatement) ? onOpenPlateCalc : undefined}
          onSetCompleted={onSetCompleted}
          rampOpen={rampChoice}
          onToggleRamp={toggleRamp}
        />
      </div>
    </div>
  )
}

/** Which exercises had their ramp folded or opened by hand, this session. */
const rampFoldChoice = new Map<string, boolean>()

/**
 * EVERY CHANGE TO AN EXERCISE LIVES IN ONE MENU — Ashley's ruling, 14 Sep
 * 2026, from three options: all of them behind the ⋮, over making them all
 * inline and over keeping Swap in both places. Runs cheap to expensive: swap
 * keeps the slot, moving keeps everything, taking out loses the slot today,
 * and the ban rewrites every week — so only the ban is styled destructive.
 * "How to do it" leads: mid-set, "how does this go?" is the commoner question.
 */
function ExerciseMenu({ ex, onOpenDetail, onOpenHistory, onSwap, onMove, canMoveUp, canMoveDown, onRemove, removeLabel = 'Take out of this session', onChangeDose, onBan, banBusy, tourOpen = false, anchor = false, onWrongExercise }: {
  ex: Exercise
  /** Shown once sets are logged: they were the wrong exercise (24 Nov 2026, WrongExerciseSheet). */
  onWrongExercise?: () => void
  onOpenDetail?: (exerciseName: string) => void
  onOpenHistory?: () => void
  onSwap: () => void
  onMove?: (direction: -1 | 1) => void
  canMoveUp?: boolean
  canMoveDown?: boolean
  onRemove?: () => void
  removeLabel?: string
  onChangeDose?: () => void
  onBan: () => void | Promise<void>
  banBusy: boolean
  /** Held open while the app tour's menu stop is on screen. */
  tourOpen?: boolean
  /** This is the tour's anchor row: its ⋮ is the one the tour scrolls to before opening the menu. */
  anchor?: boolean
}) {
  return (
    <DropdownMenu open={tourOpen ? true : undefined}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="hit-slop-44 size-7 shrink-0" aria-label="Exercise options" data-tour={anchor ? 'exmenu-anchor' : 'exmenu'}>
          <MoreVertical className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" data-tour={tourOpen ? 'exmenu-open' : undefined}>
        <UndoLastChangeItem />
        {onOpenDetail && (
          <DropdownMenuItem onClick={() => onOpenDetail(ex.name)}>
            <BookOpen className="size-3.5" />
            About this exercise
          </DropdownMenuItem>
        )}
        {onOpenHistory && (
          <DropdownMenuItem onClick={onOpenHistory}>
            <History className="size-3.5" />
            History
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onSwap} data-testid="swap-exercise">
          <ArrowRightLeft className="size-3.5" />
          Swap exercise
        </DropdownMenuItem>
        {onMove && (
          <DropdownMenuItem disabled={!canMoveUp} onClick={() => onMove(-1)} data-testid="move-up">
            <ArrowUp className="size-3.5" />
            Move earlier
          </DropdownMenuItem>
        )}
        {onMove && (
          <DropdownMenuItem disabled={!canMoveDown} onClick={() => onMove(1)} data-testid="move-down">
            <ArrowDown className="size-3.5" />
            Move later
          </DropdownMenuItem>
        )}
        {onChangeDose && (
          <DropdownMenuItem onClick={onChangeDose} data-testid="dose-exercise">
            <SlidersHorizontal className="size-3.5" />
            Change sets, reps or weight
          </DropdownMenuItem>
        )}
        {onRemove && (
          <DropdownMenuItem onClick={onRemove} data-testid="remove-exercise">
            <Trash2 className="size-3.5" />
            {removeLabel}
          </DropdownMenuItem>
        )}
        {onWrongExercise && (
          <DropdownMenuItem onClick={onWrongExercise} data-testid="wrong-exercise">
            <ArrowRightLeft className="size-3.5" />
            Logged the wrong exercise?
          </DropdownMenuItem>
        )}
        {/* Testers only (tester toolkit, 25 Nov 2026): a report that names this exercise. */}
        <TesterReportMenuItem area="exercise" itemLabel={ex.name} />
        <DropdownMenuItem variant="destructive" disabled={banBusy} onClick={onBan} data-testid="ban-exercise">
          <Ban className="size-3.5" />
          {banBusy ? 'Banning…' : 'Ban exercise'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * THE LAST CHANGE, ON THE ⋮ (tidy-up item 8, his ruling 4 Dec 2026, "Build as recommended"): the Undo line goes after 8
 * seconds, but a change can be put back for 10 minutes, so the menu offers it for the rest of that time and says plainly
 * when it is too late. Mounted with the menu's content, so the clock is read when the menu opens. The menu asks; the
 * Undo line does it and says what happened (screen-edit-undo.ts).
 */
function UndoLastChangeItem() {
  const last = useLastScreenEdit()
  const item = menuUndoFor(last, Date.now())
  if (!item) return null
  return item.kind === 'undo' ? (
    <DropdownMenuItem onClick={() => requestMenuUndo()} data-testid="menu-undo-last">
      <RotateCcw className="size-3.5" />
      {item.label}
    </DropdownMenuItem>
  ) : (
    <DropdownMenuItem disabled data-testid="menu-undo-too-late">
      <RotateCcw className="size-3.5" />
      {item.label}
    </DropdownMenuItem>
  )
}
