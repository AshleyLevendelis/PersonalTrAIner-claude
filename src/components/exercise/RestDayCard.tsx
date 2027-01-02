import { notedOnWalks } from '@/lib/gp-hold-now'
import type { TrainAnywayChoice } from '@/lib/train-today'
import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { lazyWithReload } from '@/lib/chunk-reload'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Heart, ChevronRight, ChevronDown, ArrowRight, Footprints, Bike, Waves, Dumbbell, CalendarDays } from 'lucide-react'
import { useActiveSession } from '@/hooks/useActiveSession'
import { getRecentActivityDurations, DEFAULT_ACTIVITY_MINUTES, readCardioLogs } from '@/lib/cardio-log-store'
import { runForToday, RUN_ACTIVITY, type RunToday } from '@/lib/running'
import { addDays } from '@/lib/session-move'
import type { PlannedActivity } from '@/lib/types'
import { optionalCardioMode, optionalCardioTitle } from '@/lib/activity-day'
import { PlannedSessionHero } from './PlannedSessionHero'
import { UnplannedCardioEntry, CardioReceipts, useCardioReceiptsToday, type CardioPick } from './CardioSetRow'
// Its own chunk — see the file for the measurement that put it there.
const AddCardioSession = lazyWithReload(() => import('./AddCardioSessionSheet').then(m => ({ default: m.AddCardioSession })))
import type { WorkoutDay } from '@/lib/types'

// ---------------------------------------------------------------------------
// Rest and active-recovery days as first-class calm states (LAYOUT-DESIGN.md
// §1.8) — today both are dead ends with zero controls. Rebuilt: the week
// tally, a preview of tomorrow's session (tap -> peek), an activity log
// entry, and (rest day only) a "Train anyway" escape onto another training
// day's prescription.
//
// REBUILT AGAIN 20 Sep 2026 from the `4a` handoff, and the whole point of that
// round is one sentence: THE CARD ENDED IN THREE DOTTED LINKS OF IDENTICAL
// WEIGHT, TWO OF WHICH DID COMPLETELY DIFFERENT THINGS. "Log a walk" writes one
// cardio row for today and touches nothing else; "Make Sunday a cardio day"
// runs executeCardioSession and rewrites every Sunday to the end of the block.
// Nothing on screen said so, and two of the three collided on one line —
// "Make Sunday a cardio day →Train anyway →" — the same defect MovedDayCard's
// own comment already documented, still live one card over.
//
// So the three are now three different KINDS of thing, and the kind is legible
// before the tap: logging is a one-tap chip, plan changes sit under their own
// "Change the plan" heading with their scope written in the subtitle, and no
// two controls ever share a line.
//
// COLOUR CARRIES THE SAME SPLIT: violet (--role-ai-text) is recovery and
// not-training-work, mint (--primary) is training, logged and done. That is the
// convention the exercise screen already uses for the ramp, extended here.
// ---------------------------------------------------------------------------

/** 9.5px uppercase micro-label — the card's smallest voice, used for every section heading and the track's two ends. */
const MICRO = 'text-[0.59375rem] uppercase tracking-[.12em] whitespace-nowrap'

/**
 * THE SEGMENTED WEEK TRACK, replacing "This week: 3 of 3 sessions done."
 *
 * One segment per PLANNED session, mint when done. The sentence carried the
 * same two numbers and made the reader do the arithmetic; the track is the
 * grammar the set grid already uses for progress, so a glance answers it.
 * Renders nothing when the plan has no sessions this week — the same guard the
 * sentence had, because "0 of 0" is not a reassuring thing to show somebody.
 */
function WeekTrack({ done, planned, left }: { done: number; planned: number; left?: number }) {
  if (planned <= 0) return null
  const complete = done >= planned
  // What is still AHEAD — a missed day is not "to go" (user test 8 Oct 2026, finding 18).
  const ahead = left ?? planned - done
  return (
    <div className="mt-3.5" data-testid="week-track">
      <div className="flex items-center gap-[3px]">
        {Array.from({ length: planned }, (_, i) => (
          <span
            key={i}
            data-testid={i < done ? 'week-seg-done' : 'week-seg-todo'}
            className="flex-1 h-1 rounded-[2px]"
            style={{ background: i < done ? 'var(--primary)' : 'color-mix(in srgb, var(--primary) 22%, transparent)' }}
          />
        ))}
      </div>
      <div className="mt-[5px] flex items-center justify-between gap-2">
        <span className={`${MICRO} text-primary-text glow-mint`}>This week · {done} of {planned} done</span>
        <span className={`${MICRO} text-muted-foreground`}>{complete ? 'week complete' : ahead > 0 ? `${ahead} to go` : 'none left this week'}</span>
      </div>
    </div>
  )
}

/**
 * THE ONE-TAP CHIPS, replacing the blank "what did you do" form.
 *
 * The form was not wrong, it was just the wrong DEFAULT: a rest day's most
 * likely answer is a walk, and asking for it in two free-text fields made the
 * commonest case the most expensive one.
 *
 * THE DURATION IS THE PERSON'S OWN LAST ONE. A chip that silently logs thirty
 * minutes for somebody whose walk is always fifty is putting a number they did
 * not choose into their record — so the default is read from their history and
 * falls back to thirty only when there is none. It is on the chip face before
 * the tap, which is what makes one tap honest rather than merely quick.
 *
 * LIKE A LIFTING SET since 24 Sep 2026 (Ashley's ruling — see CardioSetRow).
 * A chip no longer writes on the tap; it fills the row under it, and the mint
 * ✓ writes. Walk starts chosen, so the commonest answer is STILL one tap —
 * and now the minutes and the effort it will record are on screen first, where
 * the chip used to record an effort of 4 that nobody ever saw.
 *
 * The effort each chip starts on is Easy: this card asks about movement on a
 * day off, and an easy walk, ride or swim is what that question is for. It is
 * RPE 4, the number the chips always wrote, so an untouched tap records what it
 * did before.
 */
const QUICK_ACTIVITIES = [
  { label: 'Walk', Icon: Footprints },
  { label: 'Cycle', Icon: Bike },
  { label: 'Swim', Icon: Waves },
] as const
const QUICK_RPE = 4

function ActivityLogEntry({ alsoLabel = false, claimed = [], receiptsAbove = false }: {
  alsoLabel?: boolean
  /** What was logged today is read back above the fold this sits in, so it is not said twice. */
  receiptsAbove?: boolean
  /**
   * The activities a PRESCRIBED row on this card reads back. Each claims ONE
   * log — the same first match PlannedCardioRow takes — so a second walk
   * logged here on a walking day still reads back here rather than vanishing
   * behind the first.
   */
  claimed?: readonly string[]
}) {
  const { profileId } = useActiveSession()
  const [defaults, setDefaults] = useState<Record<string, number>>({})
  // WHAT WAS ALREADY LOGGED TODAY READS BACK ABOVE THE ROW, the way a set's
  // saved rows sit above the next empty one. A log a prescribed row on this
  // card has claimed is left out: it reads itself back there. The rule and its
  // Undo live in CardioSetRow now, shared with the training day (H7).
  const logged = useCardioReceiptsToday(claimed)
  const receipts = logged.receipts

  // Their own recent durations, per chip. Starts empty and fills in — a chip
  // is tappable the whole time, just with the fallback on it until this lands.
  useEffect(() => {
    if (!profileId) return
    let live = true
    void getRecentActivityDurations(profileId, QUICK_ACTIVITIES.map(a => a.label))
      .then(found => { if (live) setDefaults(found) })
    return () => { live = false }
  }, [profileId])

  // On easy walks (gp-hold.ts) a ride or a swim is not suggested; "Other" still records what he did.
  const picks: CardioPick[] = QUICK_ACTIVITIES.filter(a => a.label === 'Walk' || !notedOnWalks(profileId)).map(({ label, Icon }) => ({
    label,
    activity: label,
    minutes: defaults[label] ?? DEFAULT_ACTIVITY_MINUTES,
    rpe: QUICK_RPE,
    Icon,
  }))

  const asked = alsoLabel || receipts.length > 0
  // ONE LIT ✓ PER CARD. Walk is pre-chosen only when nothing else on the card
  // is asking to be tapped: on a walking day the prescribed walk is the
  // session, and a second glowing ✓ under it for "anything else" split the
  // card's one call to action in two — read off the screenshot, 24 Sep 2026.
  const preselect = claimed.length === 0 && receipts.length === 0

  return (
    <div className="mt-[18px] space-y-2" data-testid="activity-quick-log">
      <div className="flex items-center justify-between gap-2 px-0.5">
        {/* When the day already PRESCRIBES an activity, that activity has its
            own row above this. Offering "did you move today?" underneath a
            prescribed walk reads as the same question twice, so this one asks
            what it is actually for — and so does a day with a log on it. */}
        <span className={`${MICRO} text-[color:var(--role-ai-text)]`}>
          {asked ? 'Did anything else?' : 'Did you move today?'}
        </span>
        <span className={`${MICRO} text-muted-foreground`}>{preselect ? 'optional · one tap' : 'optional'}</span>
      </div>
      {!receiptsAbove && <CardioReceipts {...logged} testid="activity-logged" />}
      {/* KEYED ON THE PRE-SELECTION, so the entry starts on Walk only while
          nothing is logged and nothing else on the card asks: after a save it
          comes back with nothing chosen, and a second tap on the ✓ cannot log
          the same walk twice. */}
      <UnplannedCardioEntry key={preselect ? 'first' : 'more'} picks={picks} initialPick={preselect ? 0 : null} />
      {/* Dropped when the day already prescribes something: the plan DOES
          change on such a day, it just changed before you got here. */}
      {!alsoLabel && (
        <p className="mx-0.5 text-[0.6875rem] leading-[1.4] text-muted-foreground">
          Logs it for today. Your plan doesn&apos;t change.
        </p>
      )}
    </div>
  )
}

/**
 * THE PLAN-CHANGE GROUP — the fix this whole rebuild is for.
 *
 * Everything above this line writes a LOG. Everything inside it rewrites the
 * PLAN. The heading and the hairline are what make that a visible boundary
 * rather than a fact only the code knows, and each row's subtitle states its
 * own reach, because "today only" and "every Sunday for the rest of this
 * block" are the two things a person must not confuse.
 */
function PlanActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-[18px] border-t border-[color:var(--hairline)]" data-testid="change-the-plan">
      <p className={`${MICRO} text-muted-foreground pt-3 pb-1.5 px-0.5`}>Change the plan</p>
      {children}
    </div>
  )
}

/**
 * One plan action. A ROW, never a dotted-underline link, and never beside
 * another one: the collision this replaces was two inline links wrapping onto
 * a single line, which a full-width row cannot do.
 */
function PlanActionRow({
  icon: Icon,
  title,
  subtitle,
  onClick,
  disabled,
  testid,
}: {
  icon: typeof Dumbbell
  title: string
  subtitle: string
  onClick: () => void
  disabled?: boolean
  testid: string
}) {
  return (
    <button
      type="button"
      data-testid={testid}
      disabled={disabled}
      onClick={onClick}
      className="w-full min-h-11 flex items-center gap-2.5 py-[9px] px-0.5 text-left transition-colors hover:bg-accent/30 rounded-lg disabled:opacity-50"
    >
      <Icon className="size-4 shrink-0 text-[color:var(--role-ai-text)]" />
      <span className="flex-1 min-w-0">
        <span className="block text-[0.8125rem] text-foreground leading-tight">{title}</span>
        <span className="block text-[0.6875rem] text-muted-foreground leading-tight mt-0.5">{subtitle}</span>
      </span>
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
    </button>
  )
}

/**
 * EVERYTHING ELSE A REST DAY OFFERS, BEHIND ONE ROW (22 Dec 2026): under the optional session the card stacked a walk
 * log, a cardio-day link, "Train anyway" and "Add an exercise", so on a day meant for rest it was hard to know what to
 * press. Nothing is removed, and what was logged today stays in sight above the row.
 */
function SomethingElse({ claimed, children }: { claimed?: readonly string[] | null; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-3.5" data-testid="something-else">
      {claimed && <LoggedToday claimed={claimed} />}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        data-testid="something-else-toggle"
        className="flex min-h-12 w-full items-center justify-between gap-3 border-t border-[color:var(--hairline)] px-0.5 text-left text-[0.875rem] font-semibold text-foreground"
      >
        Do something else today
        <ChevronDown className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && children}
    </div>
  )
}

/** Today's extra activities, read back with their Undo (the fold's own rows are closed until he opens it). */
function LoggedToday({ claimed }: { claimed: readonly string[] }) {
  const logged = useCardioReceiptsToday(claimed)
  if (logged.receipts.length === 0) return null
  return <div className="mb-2 space-y-2"><CardioReceipts {...logged} testid="activity-logged" /></div>
}

/** "Make Wednesdays a cardio day": the row, then its form in the row's place. */
function MakeCardioDay({ dayName, onAdd }: { dayName: string; onAdd: (activity: string, minutes: number, targetRpe: number) => Promise<string | null> }) {
  const [open, setOpen] = useState(false)
  if (open) {
    return (
      <div className="pt-1">
        <Suspense fallback={null}>
          <AddCardioSession dayName={dayName} onAdd={onAdd} onClose={() => setOpen(false)} />
        </Suspense>
      </div>
    )
  }
  return (
    <PlanActionRow
      icon={CalendarDays}
      title={`Make ${dayName}s a cardio day`}
      /* THE PLURAL IS DELIBERATE and so is this line: executeCardioSession
         writes a STANDING session, every one of these weekdays to the end
         of the block. */
      subtitle={`Every ${dayName} for the rest of this block`}
      testid="make-cardio-day"
      onClick={() => setOpen(true)}
    />
  )
}

function TomorrowPreview({
  tomorrow,
  onPeek,
}: {
  tomorrow: { dayName: string; focus: string; detail: string }
  onPeek?: (dayName: string) => void
}) {
  return (
    <button
      type="button"
      className="mt-3.5 w-full flex items-center justify-between gap-3 rounded-[14px] bg-[color:var(--surface-raised)] px-3.5 py-3 text-left hover:bg-accent/40 transition-colors disabled:opacity-50"
      onClick={() => onPeek?.(tomorrow.dayName)}
      disabled={!onPeek}
    >
      <span className="flex flex-col gap-[3px] min-w-0">
        <span className={`${MICRO} text-primary-text glow-mint`}>Tomorrow · {tomorrow.dayName}</span>
        <span className="text-base font-semibold text-foreground leading-tight truncate">{tomorrow.focus}</span>
        {/* A STRING, not an exercise count, because an activity day has none:
            "Walk · 0 exercises" was the same lie the empty card told, one row
            smaller. The caller says what the day is measured in — exercises,
            or minutes — and this does not reformat it. */}
        <span className="text-[0.71875rem] text-muted-foreground leading-tight truncate">{tomorrow.detail}</span>
      </span>
      <ChevronRight className="size-4 text-muted-foreground shrink-0" />
    </button>
  )
}

/**
 * "TRAIN ANYWAY", ON EVERY KIND OF DAY WITH NO LIFTING SESSION (28 Nov 2026, his ruling "users can add or remove or
 * change workouts ... whatever they want, and we just guide them"): a rest day, an active recovery or planned cardio
 * day, and a day whose session moved away. Opened, it says what training through the day costs, then lists the
 * week's sessions; one already done this week is offered last, as a repeat. Borrowed for today only.
 */
export function TrainAnyway({ options, advice, onPick }: {
  options: TrainAnywayChoice[]
  advice?: string | null
  onPick: (sourceDayName: string) => void
}) {
  const [open, setOpen] = useState(false)
  if (options.length === 0) return null
  return open ? (
    <div className="py-1.5 px-0.5 space-y-2" data-testid="train-anyway-picker">
      {advice && <p className="text-[0.75rem] leading-snug text-muted-foreground" data-testid="train-anyway-advice">{advice}</p>}
      <div className="flex flex-wrap gap-1.5">
        {options.map(o => (
          <Button key={o.day} variant="outline" size="sm" className="min-h-11 h-auto py-2 text-xs" data-testid="train-anyway-option" data-repeat={o.repeat ? 'true' : undefined} onClick={() => onPick(o.day)}>
            {o.label}
          </Button>
        ))}
      </div>
    </div>
  ) : (
    <PlanActionRow
      icon={Dumbbell}
      title="Train anyway"
      subtitle="Borrow another day's session — today only"
      testid="train-anyway"
      onClick={() => setOpen(true)}
    />
  )
}

export function RestDayCard({
  dayName,
  weekTally,
  tomorrow,
  onPeek,
  trainAnywayOptions,
  trainAnywayAdvice,
  onTrainAnyway,
  onAddCardio,
  onAddExercise,
}: {
  dayName: string
  weekTally: { done: number; planned: number; left?: number }
  tomorrow?: { dayName: string; focus: string; detail: string }
  onPeek?: (dayName: string) => void
  /** Each a session he could borrow: its weekday and "Tuesday · Pull & Hinge"; one done this week is a repeat. */
  trainAnywayOptions: TrainAnywayChoice[]
  /** What training through the rest day costs (train-today.ts), shown above the choices. */
  trainAnywayAdvice?: string | null
  onTrainAnyway: (sourceDayName: string) => void
  /** Returns null on success, or a sentence to show. Absent means no plan loaded yet. */
  onAddCardio?: (activity: string, minutes: number, targetRpe: number) => Promise<string | null>
  /** Opens the add sheet for this day (fix 11): an exercise added makes it a training day, said on the card first. */
  onAddExercise?: () => void
}) {
  return (
    <Card className="bg-[color:var(--surface-deep)]">
      <CardContent className="pt-3.5 px-3 pb-5">
        <div className="flex items-center gap-3">
          {/* VIOLET, not muted grey. The colour is the fastest thing on the
              card and it should say "this is recovery", which is a state the
              plan chose — not "this is the disabled version of a training day". */}
          <div
            className="flex items-center justify-center size-10 rounded-full shrink-0"
            style={{ background: 'color-mix(in srgb, var(--role-ai) 16%, transparent)' }}
          >
            <Heart className="size-[19px] text-[color:var(--role-ai-text)]" />
          </div>
          <div className="min-w-0">
            {/* It is the page's subject, so it reads like one. */}
            <p className="text-[1.1875rem] font-semibold tracking-[-.01em] text-foreground leading-tight">Rest day · {dayName}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Recovery is where the adaptation happens.</p>
          </div>
        </div>

        <WeekTrack done={weekTally.done} planned={weekTally.planned} left={weekTally.left} />
        {tomorrow && <TomorrowPreview tomorrow={tomorrow} onPeek={onPeek} />}
        <ActivityLogEntry />

        {/* ONE GROUP, because these two are the only controls on the card that
            change the plan — and the subtitles are what stop them reading as
            the same action twice. */}
        {(trainAnywayOptions.length > 0 || onAddCardio || onAddExercise) && (
          <SomethingElse>
          <PlanActions>
            <TrainAnyway options={trainAnywayOptions} advice={trainAnywayAdvice} onPick={onTrainAnyway} />
            {onAddExercise && (
              <PlanActionRow icon={Dumbbell} title="Add an exercise" subtitle={`Makes ${dayName} a training day`} testid="rest-add-exercise" onClick={onAddExercise} />
            )}
            {onAddCardio && <MakeCardioDay dayName={dayName} onAdd={onAddCardio} />}
          </PlanActions>
          </SomethingElse>
        )}
      </CardContent>
    </Card>
  )
}

/**
 * A day whose session has LEFT for another day this week — "I'll do it
 * tomorrow". The first version kept the full session on screen under a
 * banner, copying the swapped day; Ashley, 8 Sep 2026: "it didnt move my
 * workout." So this shows the moved state and nothing of the session: where
 * it went, the week's tally, tomorrow, the activity log, and one way back.
 *
 * "Do it today instead" UNMAKES the move rather than adding a second copy.
 * With the move still recorded, training today would earn this day its tick
 * (logged work outranks 'moved' in classifyDay) while the other day still
 * showed the session as moved in — the same work owed twice. The caller
 * clears the move with the write the chat's Undo uses.
 */
export function MovedDayCard({
  focus,
  toDayName,
  weekTally,
  tomorrow,
  onPeek,
  onDoItToday,
  trainAnywayOptions = [],
  trainAnywayAdvice,
  onTrainAnyway,
}: {
  /** What left — the plan's own session for this weekday. Null when the plan cannot say. */
  focus: string | null
  toDayName: string
  weekTally: { done: number; planned: number; left?: number }
  tomorrow?: { dayName: string; focus: string; detail: string }
  onPeek?: (dayName: string) => void
  /** Resolves true when the move was cleared, false when the write failed. */
  onDoItToday: () => Promise<boolean>
  trainAnywayOptions?: TrainAnywayChoice[]
  trainAnywayAdvice?: string | null
  onTrainAnyway?: (sourceDayName: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const handleDoItToday = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const ok = await onDoItToday()
      if (!ok) setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="bg-[color:var(--surface-deep)]">
      <CardContent className="pt-3.5 px-3 pb-5">
        <div className="flex items-center gap-3">
          <div
            className="flex items-center justify-center size-10 rounded-full shrink-0"
            style={{ background: 'color-mix(in srgb, var(--role-ai) 16%, transparent)' }}
          >
            <ArrowRight className="size-[19px] text-[color:var(--role-ai-text)]" />
          </div>
          <div className="min-w-0">
            <p className="text-[1.1875rem] font-semibold tracking-[-.01em] text-foreground leading-tight" data-testid="moved-away">{focus ?? "Today's session"} → {toDayName}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Moved to {toDayName}. Nothing owed here today.</p>
          </div>
        </div>

        <WeekTrack done={weekTally.done} planned={weekTally.planned} left={weekTally.left} />
        {tomorrow && <TomorrowPreview tomorrow={tomorrow} onPeek={onPeek} />}
        <ActivityLogEntry />

        {/* THE SAME GROUP AS THE REST DAY, for the same reason. This used to be
            a bare dotted link in its own <div> — the div being the fix for two
            links running together as "Log a walk or other activityDo it today
            instead". The group is the better version of that fix: it is a row,
            so it cannot share a line with anything, and it now says what it
            reaches. One action here, not two, because unmaking a move is the
            only plan change this day offers. */}
        <PlanActions>
          <PlanActionRow
            icon={Dumbbell}
            title={busy ? 'Putting it back…' : 'Do it today instead'}
            subtitle={`Brings the session back from ${toDayName} — it stops being owed there`}
            testid="do-it-today"
            disabled={busy}
            onClick={handleDoItToday}
          />
          {onTrainAnyway && <TrainAnyway options={trainAnywayOptions} advice={trainAnywayAdvice} onPick={onTrainAnyway} />}
        </PlanActions>
        {failed && (
          <p className="mt-2 text-[0.6875rem] leading-[1.4] text-[color:var(--role-warn-text)]">
            That didn&apos;t save — the session is still on {toDayName}. Try again in a moment.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

export function ActiveRecoveryCard({
  workout,
  weekTally,
  tomorrow,
  onPeek,
  onAddCardio,
  raceDate,
  trainAnywayOptions = [],
  trainAnywayAdvice,
  onTrainAnyway,
  onAddExercise,
}: {
  workout: WorkoutDay
  weekTally: { done: number; planned: number; left?: number }
  tomorrow?: { dayName: string; focus: string; detail: string }
  onPeek?: (dayName: string) => void
  onAddCardio?: (activity: string, minutes: number, targetRpe: number) => Promise<string | null>
  /** His race date (running.ts): the two weeks before it are lighter. */
  raceDate?: string | null
  trainAnywayOptions?: TrainAnywayChoice[]
  trainAnywayAdvice?: string | null
  onTrainAnyway?: (sourceDayName: string) => void
  /** Opens the add sheet for this day (fix 11), as the rest day card's. */
  onAddExercise?: () => void
}) {
  const cardio = workout.recommendedCardio
  // A DAY WHOSE WHOLE PLAN IS AN ACTIVITY SHOWS THE ACTIVITY. The beginner's
  // walking plan (toStartingOutDay) has always carried a real prescription —
  // minutes, effort, and a reason written for a person — and no screen read it,
  // so the one card that could render it fell straight through to the blank
  // "log a walk" form. The plan said walk 20 minutes; the screen asked what you
  // did. This is not an add-on like recommendedCardio: it IS the session, which
  // is why it leads the card and why the card stops calling itself recovery.
  const planned = useRunHeldToLog(workout.plannedActivity, raceDate ?? null)
  return (
    // THE RECOVERY COLOUR, as the rest day (Ashley's handoff, 4 Nov 2026, Exercise Screen option 4b): amber is for
    // warnings such as "That didn't save", and this card had kept it from before the 20 Sep rest-day rebuild.
    <Card className="bg-[color:var(--surface-deep)]">
      <CardContent className="py-4 space-y-3">
        {/* TODAY'S CARDIO SESSION, DRAWN AS A SESSION (his request 25 Nov 2026, PlannedSessionHero.tsx): the weight
            day's hero, the session's numbers, one big Start, and the one-tap log under it. */}
        {planned ? (
          <PlannedSessionHero dayName={workout.day} focus={workout.focus} planned={planned} />
        ) : cardio ? (
          /* THE OPTIONAL CARDIO, DRAWN AS TODAY'S SESSION IS, UNDER A BANNER SAYING IT IS OPTIONAL (his 25 Nov 2026
             screenshot: "It should look more like this ... with a banner to say its optional, so users dont think they
             are being forced into a workout in their rest day"). Same Start, same one-tap log, same Undo. */
          <OptionalCardioHero dayName={workout.day} cardio={cardio} />
        ) : (
          <div className="flex items-center gap-3">
            <div
              className="flex items-center justify-center size-10 rounded-full shrink-0"
              style={{ background: 'color-mix(in srgb, var(--role-ai) 16%, transparent)' }}
            >
              <Heart className="size-[19px] text-[color:var(--role-ai-text)]" />
            </div>
            <div className="space-y-0.5">
              <p className="text-[1.1875rem] font-semibold tracking-[-.01em] text-foreground leading-tight" data-testid="activity-day-title">
                {`Active recovery · ${workout.day}`}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">{workout.focus}</p>
            </div>
          </div>
        )}
        <WeekTrack done={weekTally.done} planned={weekTally.planned} left={weekTally.left} />
        {/* NOT BOTH. recommendedCardio is a SUGGESTION for an otherwise-empty
            day; plannedActivity is what the plan prescribes for it. Showing
            both put "Cycle · 35m · RPE 3" directly above "Active Recovery Walk
            or Light Swim" and left the person to guess which was the session —
            the same unanswerable question the type comment warns about, on
            screen instead of in the data. Found by the driver, on a real card. */}
        {/* THE OPTIONAL CARDIO STARTS A TIMER TOO (24 Nov 2026), and logs the same way. */}
        {tomorrow && <TomorrowPreview tomorrow={tomorrow} onPeek={onPeek} />}
        {/* AN EMPTY RECOVERY DAY HAS NO SESSION TO LEAD WITH, so its walk log stays in sight; under a session it folds. */}
        {!planned && !cardio && <ActivityLogEntry />}
        <SomethingElse claimed={planned ? [planned.activity] : cardio ? [cardio.activity] : null}>
          {(planned || cardio) && <ActivityLogEntry alsoLabel={!!planned} claimed={[(planned ?? cardio)!.activity]} receiptsAbove />}
          {((onTrainAnyway && trainAnywayOptions.length > 0) || onAddExercise || (onAddCardio && !planned)) && (
            <PlanActions>
              {onTrainAnyway && trainAnywayOptions.length > 0 && <TrainAnyway options={trainAnywayOptions} advice={trainAnywayAdvice} onPick={onTrainAnyway} />}
              {onAddExercise && <PlanActionRow icon={Dumbbell} title="Add an exercise" subtitle={`Makes ${workout.day} a training day`} testid="rest-add-exercise" onClick={onAddExercise} />}
              {/* Not once the day HAS a prescription: there is nothing to add. */}
              {onAddCardio && !planned && <MakeCardioDay dayName={workout.day} onAdd={onAddCardio} />}
            </PlanActions>
          )}
        </SomethingElse>
      </CardContent>
    </Card>
  )
}

/**
 * TODAY'S RUN, HELD TO WHAT HE HAS RUN (his 13 Nov 2026 strategy, slice 6; running.ts `runForToday`): a continuous run
 * is never more than 10% longer than the longest run he logged in the last 30 days. The plan's number comes back
 * unchanged for anything that is not a run, and while the logs are still being read.
 */
function useRunHeldToLog(planned: PlannedActivity | undefined, raceDate: string | null): (PlannedActivity & { heldBack?: string | null }) | undefined {
  const { profileId, date } = useActiveSession()
  const [held, setHeld] = useState<RunToday | null>(null)
  const isRun = planned?.activity === RUN_ACTIVITY
  useEffect(() => {
    if (!isRun || !profileId || !planned) { setHeld(null); return }
    let live = true
    const from = addDays(date, -30)
    void readCardioLogs(profileId, { from, to: date }).then(read => {
      if (!live) return
      setHeld(runForToday(planned, date, read.rows.map(r => ({ date: r.date, minutes: r.duration_minutes, activity: r.activity_name })), raceDate))
    })
    return () => { live = false }
  }, [isRun, profileId, date, planned, raceDate])
  if (!planned) return undefined
  if (!held || !isRun) return planned
  // HELD BACK, THE PLAN'S OWN WORDS STEP ASIDE: they name the planned minutes (and any Steady part), and a run kept short
  // to what he has run is run Easy throughout. Found on the screen: "Kept to 25 minutes" above "then 30 minutes Easy".
  if (held.heldBack && held.minutes < planned.duration) {
    return { ...planned, duration: held.minutes, heldBack: held.heldBack, reason: 'Easy throughout: you can talk in full sentences.', targetRpe: Math.min(planned.targetRpe ?? 4, 4) }
  }
  return { ...planned, duration: held.minutes, heldBack: held.heldBack }
}

/**
 * ANOTHER DAY'S RECOVERY CARD (his report 25 Nov 2026, a future Saturday: "Why do rest days look like this. The optional
 * rest day exercises should be loggable like other exercises"). A peeked rest day with optional cardio was one grey
 * sentence ("Saturday is a rest day. Optional: Zone 2 ... · 39 min · Easy.") while the same day, opened ON the day, has
 * been the recovery card with a loggable row since 24 Sep. Now it is that card: the same head, the same row. On a past
 * day inside the last two weeks the row logs to THAT day; on a day to come it shows what to do and says when it can be
 * logged, as a peeked training day's exercises are read-only until their day.
 */
export function PeekRecoveryDay({
  dayName,
  date,
  today,
  cardio,
  back,
}: {
  dayName: string
  date: string
  today: string
  cardio: { activity: string; duration: number; targetRpe?: number; reason?: string; in_plan?: true }
  back: ReactNode
}) {
  const mode = optionalCardioMode(date, today)
  return (
    <Card className="bg-[color:var(--surface-deep)]" data-testid="peek-recovery-day">
      <CardContent className="py-4 space-y-3">
        <OptionalCardioHero
          dayName={dayName}
          cardio={cardio}
          kicker={date === today ? undefined : dayName}
          onDate={mode === 'log' && date !== today ? date : undefined}
          previewNote={mode === 'ahead' ? `You can log it on ${dayName}.` : mode === 'closed' ? 'Too far back to log here.' : undefined}
        />
        <div className="flex justify-center">{back}</div>
      </CardContent>
    </Card>
  )
}

/** A rest day's cardio as a session hero: its name as the title, its choices and pace under it, and the banner first where it is optional (not part of the plan, RecommendedCardio.in_plan). */
function OptionalCardioHero({ dayName, cardio, kicker, onDate, previewNote }: {
  dayName: string
  cardio: { activity: string; duration: number; targetRpe?: number; reason?: string; in_plan?: true }
  kicker?: string
  onDate?: string
  previewNote?: string
}) {
  const { title, detail } = optionalCardioTitle(cardio.activity)
  // The generator's stock reason ("recovery-compatible conditioning") says nothing the banner above has not said plainly.
  const reason = /recovery-compatible conditioning/i.test(cardio.reason ?? '') ? undefined : cardio.reason
  return (
    <PlannedSessionHero
      optional={!cardio.in_plan}
      testid="optional-cardio"
      dayName={dayName}
      focus={title}
      subtitle={detail ? detail[0].toUpperCase() + detail.slice(1) : detail}
      planned={{ activity: cardio.activity, duration: cardio.duration, targetRpe: cardio.targetRpe, reason }}
      kicker={kicker}
      onDate={onDate}
      previewNote={previewNote}
    />
  )
}
