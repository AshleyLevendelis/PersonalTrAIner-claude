import { gpHoldSay, isGpHoldSay, isWalkName } from '@/lib/gp-hold'
import { noteGpHold } from '@/lib/gp-hold-now'
import { TOUR_OPENS, useTourStage } from '@/lib/tour-stage'
import { shortDate as shortDateLabel } from '@/lib/day-labels'
import { Suspense, useEffect, useState } from 'react'
import { ChevronRight, Pencil, Play, Plus } from 'lucide-react'
import { lazyWithReload } from '@/lib/chunk-reload'
import { getAppNow } from '@/lib/dev-clock'
import { useActiveSession } from '@/hooks/useActiveSession'
import { getSetsForDates } from '@/lib/set-log-store'
import { getExerciseId } from '@/lib/exercise-db'
import type { EquipmentAccess, UserProfile } from '@/lib/types'
import { type OwnWorkout, ownWorkoutsOn, subscribeOwnWorkouts, newOwnWorkout, ownWorkoutSummary, saveOwnWorkout, isOwnWorkoutNow, ownRestWorkoutId } from '@/lib/own-workout'
import {
  type OwnPlan, type PlansSync, planIsWalking, ownPlans, subscribeOwnPlans, newOwnPlan, planSummary, setPlanOnDate, syncOwnPlans, workoutFromPlan,
  planStopsOn,
} from '@/lib/own-workout-plans'
import { onOwnWorkoutOpen, takeOwnWorkoutOpen } from '@/lib/own-workout-open'
import { useRecording } from '@/lib/recording-store'
import { useOwnInstead } from '@/hooks/useOwnInstead'
import { onOpenRequest, takeOwnWorkoutRequest } from '@/lib/open-request'
import { circuitCardLine } from '@/lib/own-circuit-line'
import { cardioKindsFor, customCardioName } from '@/lib/cardio-kinds'
import { zonesBarred } from '@/lib/health-conditions'

// The workout screen and the builder are their own downloads: most days nobody opens them.
const OwnWorkoutSheet = lazyWithReload(() => import('./OwnWorkoutSheet'))
const OwnPlanEditor = lazyWithReload(() => import('./OwnPlanEditor'))
// The cardio workout once it has begun: its clock, End and summary (RecordActivityCard). Its own download.
const RecordActivityCard = lazyWithReload(() => import('@/components/RecordActivityCard'))

/** Read once a session per person: the table where phones meet (own-workout-plans.ts). */
const synced = new Map<string, Promise<PlansSync>>()

/**
 * A DAY'S OWN WORKOUTS, AND THE WAY TO START, LOG OR PLAN ONE (his request 25 Nov 2026; own-workout.ts and
 * own-workout-plans.ts). Under the day's card: every workout of his own done on that date, every saved workout he put on
 * it, then "Start a workout" today ("Start a separate workout" beside the plan's), "Log a workout you did" on a
 * past day, or "Plan a workout" on a day ahead. Start opens a choice: an empty workout, or one of his saved ones.
 *
 * AND CARDIO, FROM THE SAME START (his words 27 Nov 2026: "going to exercise, clicking start workout, choosing a
 * workout, i.e. walk, jog, run, hill sprints, assault bike etc. and pressing start"). Today's chooser opens with the
 * cardio he can do (cardio-kinds.ts); he picks one and presses Start, and the workout is recorded from that moment:
 * time always, heart rate and calories from his watch or strap, steps and distance when it is on foot. It is drawn
 * here, on the day, until he ends and logs it. It used to live on Tools as a separate thing.
 */
export function OwnWorkoutDay({ profileId, date, today, weekNumber, planHasSession, equipmentAccess, profile, exclusions, onDayChanged, swappedFor = null, heldDone = false }: {
  profileId: string | undefined
  date: string
  today: string
  weekNumber: number | null
  /** The plan has a session on this day (lifting or a planned activity), so his own is a SEPARATE one beside it. */
  planHasSession: boolean
  equipmentAccess?: EquipmentAccess | null
  profile?: UserProfile | null
  exclusions?: string[]
  /** A plan day changed under it (a swap it stood in for put back): the screen re-reads its week. */
  onDayChanged?: () => void
  /** What today was swapped for: a workout of his own of that name is at the top of Exercise, so it is not listed here. */
  swappedFor?: string | null
  /** Today's session was closed because he ticked a sign (gp-hold.ts): no separate workout is offered beside it. */
  heldDone?: boolean
}) {
  const session = useActiveSession()
  const [done, setDone] = useState<OwnWorkout[]>([])
  const [plans, setPlans] = useState<OwnPlan[]>([])
  const [sync, setSync] = useState<PlansSync | null>(null)
  const [open, setOpen] = useState<OwnWorkout | null>(null)
  const [choosingState, setChoosing] = useState(false)
  // THE TOUR'S START-A-WORKOUT STOP opens the chooser, today only (tidy-up, 4 Dec 2026); nothing is started by it.
  const tourStage = useTourStage()
  // Opened by the tour's Start a workout stop only when he has not opened it himself.
  const tourShows = !choosingState && tourStage === TOUR_OPENS.startWorkout && date === today
  const choosing = choosingState || tourShows
  const [editing, setEditing] = useState<{ plan: OwnPlan; isNew: boolean } | null>(null)
  // CARDIO: what he has picked on the chooser (a listed kind's name, or 'other' with what he typed). The workout
  // itself, once started, is drawn at the top of Exercise (ActiveCardio, below).
  const recording = useRecording()
  const [cardioPick, setCardioPick] = useState<string | null>(null)
  const [cardioTyped, setCardioTyped] = useState('')
  useEffect(() => {
    if (!profileId) return
    const read = () => { setDone(ownWorkoutsOn(profileId, date)); setPlans(ownPlans(profileId)) }
    read()
    const a = subscribeOwnWorkouts(read)
    const b = subscribeOwnPlans(read)
    if (!synced.has(profileId)) synced.set(profileId, syncOwnPlans(profileId))
    let alive = true
    void synced.get(profileId)!.then(s => { if (alive) setSync(s) })
    return () => { alive = false; a(); b() }
  }, [profileId, date])
  const [planStop, setPlanStop] = useState<string | null>(null)
  if (!profileId) return null
  noteGpHold(profile)

  const isToday = date === today
  const ahead = date > today
  const nowIso = () => getAppNow(profileId).toISOString()
  // A saved workout put on this day and not yet started here.
  const atTop = (name: string) => isToday && !!swappedFor && name === swappedFor
  const onThisDay = plans.filter(p => p.onDates.includes(date) && !done.some(w => w.planId === p.id) && !atTop(p.name))

  // WAITING FOR A GP (gp-hold.ts): from today on, an easy walk is what starts here, and it says why. A past day is a record.
  const waiting = profile && date >= today ? gpHoldSay(profile) : null
  // ONE DOOR INTO A LIVE WORKOUT: the store refuses to open one that may not start (own-workout.ts asHeld), and then nothing opens.
  const begin = (w: OwnWorkout) => {
    if (!saveOwnWorkout(profileId, w) && waiting) { setPlanStop(waiting); return }
    setChoosing(false); setOpen(w)
  }
  const startEmpty = () => begin(newOwnWorkout(date, isToday ? 'live' : 'after', nowIso()))
  // A SAVED WORKOUT STARTED: its sets numbered after the day's. Today the session's own logs say what is taken; a past
  // day is read first (a failed read numbers from the workout alone, and the log's write renumbers within itself).
  const startPlan = async (p: OwnPlan) => {
    // THE DAY'S OWN STOPS ARE ASKED HERE, IN THE START ITSELF, today or a day ahead (27 Dec 2026: the planned row's Start came
    // straight here and opened five sets of squats for somebody waiting for a GP). A past day is a record, never asked.
    const stop = profile && date >= today ? planStopsOn(p, profile, exclusions ?? [], date) : null
    setPlanStop(stop ? stopSays(p, stop) : null)
    if (stop) return
    let takenPast = new Map<string, number[]>()
    if (!isToday) {
      try {
        for (const l of (await getSetsForDates(profileId, [date])).get(date) ?? []) {
          const id = l.exercise_id ?? getExerciseId(l.exercise_name)
          takenPast.set(id, [...(takenPast.get(id) ?? []), l.set_number])
        }
      } catch { takenPast = new Map() }
    }
    const taken = (id: string) => isToday
      ? session.logs.filter(l => (l.exercise_id ?? getExerciseId(l.exercise_name)) === id).map(l => l.set_number)
      : takenPast.get(id) ?? []
    begin(workoutFromPlan(p, date, isToday ? 'live' : 'after', nowIso(), taken))
  }
  const stopSays = (p: OwnPlan, stop: string) => isGpHoldSay(stop) ? stop : `${p.name} can't go on ${isToday ? 'today' : 'that day'}: ${stop}`
  // A DAY IT STOOD IN FOR GETS ITS PLAN SESSION BACK (the lead's review, 18 Dec 2026, M9): a weekly workout put on
  // "instead of" the plan's sessions swapped each of its days under its own name; taking a day off, or deleting it,
  // puts those days back (only a swap that names it: one made some other way is not its to undo). Days gone by stay.
  const releaseSwaps = (p: OwnPlan, dates: readonly string[]) => {
    if (!profileId) return
    const ahead = dates.filter(d => d >= today)
    if (ahead.length === 0) return
    void Promise.all([import('@/lib/daily-tracking'), import('@/lib/designer-swaps')]).then(async ([m, ds]) => {
      // BY ITS ID, NOT ITS NAME (H6, the lead's third review 3a/3d): each day's mark says what was written there, so a
      // renamed workout still finds its swap, and a day another workout of the same name stood in for is not touched.
      const release = ds.swapsToRelease(ds.readDesignerSwaps(profileId), p.id, p.name, ahead)
      const results = await Promise.all(release.map(r => m.clearSwapIfNamed(profileId, r.date, r.activity, p.id)))
      // Its kept marks go only once the swap is cleared, never on 'not-ours' (3a).
      ds.forgetDesignerSwaps(profileId, release.filter((_, k) => results[k] === 'cleared').map(r => r.date), p.id)
      if (results.includes('cleared')) onDayChanged?.()
      if (results.includes('failed')) setPlanStop(`Couldn't put the plan's session back on ${results.filter(r => r === 'failed').length === 1 ? 'that day' : 'those days'}. Check your signal and take it off again.`)
    }).catch(() => setPlanStop("Couldn't put the plan's session back. Check your signal and take it off again."))
  }
  const takeOff = (p: OwnPlan) => { setPlanOnDate(profileId!, p.id, date, false, nowIso()); releaseSwaps(p, [date]) }
  const reopen = (w: OwnWorkout) => setOpen(w.date !== today && w.mode === 'live' ? { ...w, mode: 'after' } : w)
  const pick = (p: OwnPlan) => {
    if (!ahead) { void startPlan(p); return }
    // PUT ON A DAY AHEAD: the same stops, on that day.
    const stop = profile ? planStopsOn(p, profile, exclusions ?? [], date) : null
    setPlanStop(stop ? stopSays(p, stop) : null)
    if (!stop) { setPlanOnDate(profileId, p.id, date, true, nowIso()); setChoosing(false) }
  }

  const cardioName = cardioPick === 'other' ? customCardioName(cardioTyped) : cardioPick
  const startCardio = () => {
    if (!cardioName) return
    setChoosing(false); setCardioPick(null); setCardioTyped('')
    // The recorder is its own download, fetched on this press (recording-store.ts holds only whether one is open).
    const name = cardioName
    void import('@/lib/activity-recording').then(m => m.startRecording(name, new Date(), profileId))
  }

  const startLabel = ahead ? 'Plan a workout' : !isToday ? 'Log a workout you did' : planHasSession ? 'Start a separate workout' : 'Start a workout'

  // TODAY'S WORKOUT GOING ON NOW IS AT THE TOP OF EXERCISE (OwnWorkoutNow, below), so it is not listed here twice.
  const listed = done.filter(w => !isOwnWorkoutNow(w, today) && !atTop(w.name))

  return (
    <div className="mt-3 flex flex-col gap-2" data-testid="own-day">
      {listed.map(w => (
        <button key={w.id} type="button" data-testid="own-day-workout" data-finished={w.finishedAtIso ? 'true' : 'false'} onClick={() => reopen(w)}
          className="flex min-h-[60px] items-center gap-3 rounded-2xl bg-card px-4 py-3 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-[0.65625rem] font-semibold uppercase tracking-[.18em] text-primary-text">
              {w.scoreLine ? 'Your workout · done' : w.finishedAtIso || !isToday ? 'Your workout' : 'Your workout · in progress'}
            </span>
            <span className="mt-0.5 block truncate text-[1rem] font-semibold">{w.name || 'My workout'}</span>
            <span className="block text-[0.8125rem] text-muted-foreground" data-testid="own-day-summary">{ownLine(w)}</span>
          </span>
          <span className="shrink-0 text-[0.8125rem] font-semibold text-primary-text">{w.finishedAtIso || !isToday ? 'Open' : 'Continue'}</span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      ))}

      {/* HIS SAVED WORKOUTS PUT ON THIS DAY: Start today, Log it on a past day, take it off a day ahead. */}
      {onThisDay.map(p => (
        <div key={p.id} className={`flex min-h-[60px] items-center gap-3 rounded-2xl bg-card px-4 py-3 ${waiting && !planIsWalking(p) ? 'opacity-50' : ''}`} data-testid="own-day-planned" data-name={p.name}>
          <span className="min-w-0 flex-1">
            <span className="block text-[0.65625rem] font-semibold uppercase tracking-[.18em] text-[color:var(--role-ai-text)]">Planned · your workout</span>
            <span className="mt-0.5 block truncate text-[1rem] font-semibold">{p.name}</span>
            {/* Waiting for a GP: greyed, with no Start. The message above it, or the chooser's line, says why, once. */}
            <span className="block text-[0.8125rem] text-muted-foreground" data-testid="own-day-planned-summary">{waiting && !planIsWalking(p) ? null : circuitCardLine(p) ?? planSummary(p)}</span>
          </span>
          {waiting && !ahead && !planIsWalking(p) ? null : ahead ? (
            <button type="button" data-testid="own-day-unplan" onClick={() => takeOff(p)} className="min-h-11 shrink-0 px-2 text-[0.8125rem] text-muted-foreground">Take off</button>
          ) : (
            <button type="button" data-testid="own-day-planned-start" onClick={() => void startPlan(p)}
              className="min-h-11 shrink-0 rounded-full px-4 text-[0.875rem] font-semibold"
              style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}>{isToday ? 'Start' : 'Log it'}</button>
          )}
        </div>
      ))}

      {planStop && !(choosing && waiting === planStop) && <p role="alert" className="px-1 text-[0.8125rem] text-[color:var(--role-warn-text)]" data-testid="own-plan-stop">{planStop}</p>}

      {heldDone && isToday ? null : choosing ? (
        <div className="rounded-2xl bg-[color:var(--surface-deep)] p-3" data-testid="own-chooser" data-tour={tourShows ? 'ownchooser' : undefined}
          // OPENED BY THE TOUR, IT IS A PICTURE (the lead's review, 5 Dec 2026): a tap or a key on it starts nothing.
          aria-disabled={tourShows || undefined} style={tourShows ? { pointerEvents: 'none' } : undefined}
          onClickCapture={tourShows ? e => { e.preventDefault(); e.stopPropagation() } : undefined}
          onKeyDownCapture={tourShows ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation() } } : undefined}>
          {waiting && <p className="mb-3 text-[0.8125rem]" data-testid="own-gp-hold">{waiting}</p>}
          <p className="ds-label-compact mb-2">{ahead ? 'Put one of your workouts on this day' : 'Which workout?'}</p>
          {/* CARDIO FIRST: pick one, press Start. Today only (a recording is now), and never over one already open. */}
          {isToday && !recording && (
            <div className="mb-3" data-testid="own-choose-cardio">
              <p className="mb-1.5 text-[0.75rem] text-muted-foreground">Cardio · timed, with your heart rate, and your steps when it’s on foot</p>
              <div role="radiogroup" aria-label="Cardio workout" className="flex flex-wrap gap-1.5">
                {[...cardioKindsFor(equipmentAccess), { label: 'Something else', activity: 'other' }].filter(k => !waiting || isWalkName(k.activity)).map(k => {
                  const on = cardioPick === k.activity
                  return (
                    <button key={k.activity} type="button" role="radio" aria-checked={on} data-cardio-kind={k.activity} onClick={() => setCardioPick(on ? null : k.activity)}
                      className={`min-h-11 rounded-full border px-3.5 text-[0.875rem] ${on ? 'border-transparent bg-primary/20 font-semibold text-primary-text' : 'border-[color:var(--hairline)] text-foreground'}`}>
                      {k.label}
                    </button>
                  )
                })}
              </div>
              {cardioPick === 'other' && (
                <input type="text" value={cardioTyped} onChange={e => setCardioTyped(e.target.value)} maxLength={40} placeholder="What is it? e.g. Football, Boxing"
                  aria-label="Name of the workout" data-testid="own-cardio-name"
                  className="mt-2 h-11 w-full rounded-xl border border-[color:var(--hairline)] bg-card px-3 text-[0.9375rem]" />
              )}
              {cardioPick && (
                <button type="button" data-testid="own-cardio-start" disabled={!cardioName} onClick={startCardio}
                  className="mt-2.5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[1rem] font-semibold disabled:opacity-50"
                  style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}>
                  <Play className="size-4 fill-current" aria-hidden /> {cardioName ? `Start ${cardioName}` : 'Start'}
                </button>
              )}
              <p className="ds-label-compact mb-0 mt-4">Weights</p>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            {!ahead && (
              <button type="button" data-testid="own-choose-empty" onClick={startEmpty} disabled={!!waiting} className="disabled:opacity-50 flex min-h-[52px] items-center gap-3 rounded-xl bg-card px-3.5 text-left">
                <Plus className="size-4 shrink-0" aria-hidden />
                <span className="flex-1"><span className="block text-[0.9375rem] font-semibold">Empty workout</span><span className="block text-[0.75rem] text-muted-foreground">Add exercises as you go</span></span>
              </button>
            )}
            {plans.map(p => (
              <div key={p.id} className="flex min-h-[52px] items-center gap-2 rounded-xl bg-card pl-3.5" data-testid="own-choose-plan" data-name={p.name}>
                <button type="button" data-testid="own-choose-plan-go" onClick={() => pick(p)} disabled={!!waiting && !planIsWalking(p)} className="disabled:opacity-50 flex min-h-[52px] flex-1 flex-col justify-center text-left">
                  <span className="text-[0.9375rem] font-semibold">{p.name}</span>
                  <span className="text-[0.75rem] text-muted-foreground">{circuitCardLine(p) ?? planSummary(p)}</span>
                </button>
                <button type="button" aria-label={`Edit ${p.name}`} data-testid="own-choose-plan-edit" onClick={() => setEditing({ plan: p, isNew: false })} className="flex size-11 shrink-0 items-center justify-center text-muted-foreground">
                  <Pencil className="size-4" aria-hidden />
                </button>
              </div>
            ))}
            <button type="button" data-testid="own-choose-build" onClick={() => setEditing({ plan: newOwnPlan(nowIso()), isNew: true })} disabled={!!waiting}
              className="disabled:opacity-50 flex min-h-11 items-center gap-2 px-1 text-[0.875rem] font-semibold text-primary-text">
              <Plus className="size-4" aria-hidden /> Build a new workout
            </button>
          </div>
          {sync === 'phone' && plans.length > 0 && (
            <p className="mt-2 text-[0.75rem] text-muted-foreground" data-testid="own-sync-phone">Saved on this phone. Another phone won't show them yet.</p>
          )}
          <button type="button" className="mt-1 min-h-11 text-[0.8125rem] text-muted-foreground" data-testid="own-chooser-cancel" onClick={() => setChoosing(false)}>Cancel</button>
        </div>
      ) : (
        <button type="button" data-testid="own-start" onClick={() => setChoosing(true)}
          className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-dashed px-4 text-[0.875rem] font-semibold">
          <Plus className="size-4" aria-hidden />
          {startLabel}
        </button>
      )}

      {open && (
        <Suspense fallback={null}>
          <OwnWorkoutSheet
            profileId={profileId}
            workout={open}
            dayLabel={dayLabelFor(date, isToday)}
            weekNumber={weekNumber}
            dayName={weekdayOf(date)}
            markDayDone={!planHasSession}
            equipmentAccess={equipmentAccess}
            profile={profile}
            exclusions={exclusions}
            onClose={() => setOpen(null)}
          />
        </Suspense>
      )}
      {editing && (
        <Suspense fallback={null}>
          <OwnPlanEditor
            profileId={profileId}
            plan={editing.plan}
            isNew={editing.isNew}
            equipmentAccess={equipmentAccess}
            profile={profile}
            exclusions={exclusions}
            // BUILT FROM A DAY AHEAD, IT GOES ON THAT DAY: that is why he opened it there.
            onSaved={p => { if (editing.isNew && ahead) setPlanOnDate(profileId, p.id, date, true, nowIso()); setEditing(null) }}
            onClose={() => setEditing(null)}
            onDeleted={p => releaseSwaps(p, p.onDates)}
          />
        </Suspense>
      )}
    </div>
  )
}

/**
 * HIS OWN WORKOUT GOING ON NOW, AT THE TOP OF EXERCISE (his live report, 20 Dec 2026: "I asked for a hotel workout but it
 * wasn't added to my exercises"). The chat said "started, on Exercise", and it was: under the whole rest-day card, about
 * 1,350 px down a 844 px screen. Started today and not finished, it is drawn here, above the day's card, whatever day is
 * showing, as the cardio recording is; the day's own list leaves it out. Nothing when there is none.
 */
export function OwnWorkoutNow({ profileId, today, weekNumber, planHasSession, equipmentAccess, profile, exclusions, swappedFor = null }: {
  profileId: string | undefined
  today: string
  weekNumber: number | null
  planHasSession: boolean
  equipmentAccess?: EquipmentAccess | null
  profile?: UserProfile | null
  exclusions?: string[]
  /** What today's session was swapped for. A workout of his own of that name is today's: here, to do or done. */
  swappedFor?: string | null
}) {
  const session = useActiveSession()
  const instead = useOwnInstead(profileId, today, swappedFor)
  noteGpHold(profile)
  const held = !!profile && !!gpHoldSay(profile)
  const [now, setNow] = useState<OwnWorkout[]>([])
  const [open, setOpen] = useState<OwnWorkout | null>(null)
  useEffect(() => {
    if (!profileId) return
    // (Waiting for a GP, one left open asks for no more sets here; what he saved in it is in his history.)
    const read = () => setNow(held ? [] : ownWorkoutsOn(profileId, today).filter(w => isOwnWorkoutNow(w, today)))
    read()
    return subscribeOwnWorkouts(read)
  }, [profileId, today, held])
  // ITS REST GOES WITH IT (22 Dec 2026: the bar ran on after Finish, on every tab): finished here or on the watch, removed,
  // or closed with nothing saved.
  const { restLabel, dismissRest } = useActiveSession()
  useEffect(() => {
    const of = ownRestWorkoutId(restLabel)
    if (of && profileId && !ownWorkoutsOn(profileId, today).some(w => w.id === of && isOwnWorkoutNow(w, today))) dismissRest()
  }, [now, restLabel, dismissRest, profileId, today])
  // A tap on "Rest done" anywhere in the app comes back into the workout.
  useEffect(() => {
    const step = () => { if (!held && now.length > 0 && takeOwnWorkoutOpen()) setOpen(o => o ?? now[now.length - 1]) }
    step()
    return onOwnWorkoutOpen(step)
  }, [now])
  // STARTED FROM HERE as the day's own Start starts it: its sets numbered after any already on today.
  const [planStop, setPlanStop] = useState<string | null>(null)
  const start = (p: OwnPlan) => {
    // The day's own stops, asked in the start itself: Home's button came straight here (27 Dec 2026).
    const stop = profile ? planStopsOn(p, profile, exclusions ?? [], today) : null
    setPlanStop(stop ? (isGpHoldSay(stop) ? stop : `${p.name} can't go on today: ${stop}`) : null)
    if (stop) return
    const taken = (id: string) => session.logs.filter(l => (l.exercise_id ?? getExerciseId(l.exercise_name)) === id).map(l => l.set_number)
    const w = workoutFromPlan(p, today, 'live', getAppNow(profileId!).toISOString(), taken)
    if (saveOwnWorkout(profileId!, w) || !held) setOpen(w)
  }
  // ASKED FOR FROM HOME'S START (open-request.ts), including when Exercise mounts because of it.
  useEffect(() => {
    const take = () => {
      if (!instead) return
      const name = takeOwnWorkoutRequest()
      if (name !== instead.name) return
      // (Waiting for a GP: one left open is not opened again; the sheet itself refuses a live one too.)
      if (instead.state === 'todo') start(instead.plan); else if (!(held && instead.state === 'open')) setOpen(instead.workout)
    }
    take()
    return onOpenRequest(take)
  })
  if (!profileId || (now.length === 0 && !open && !instead && !planStop)) return null
  // Waiting for a GP: nothing of his is still to do today but a walk.
  const todo = instead?.state === 'todo' && !(held && !planIsWalking(instead.plan)) ? instead.plan : null
  const done = instead?.state === 'done' ? instead.workout : null
  return (
    <div className="flex flex-col gap-2" data-testid="own-now">
      {/* TODAY IS THIS WORKOUT, AND IT IS STILL TO DO (22 Dec 2026): its Start was two screens down, under the session he
          had swapped away. The day's own stops are asked again, as its chooser asks them. */}
      {todo && (
        <div className="flex min-h-[68px] items-center gap-3 rounded-2xl bg-card px-4 py-3" style={{ border: '1px solid rgba(var(--glow-rgb), .45)' }} data-testid="own-today" data-name={todo.name}>
          <span className="min-w-0 flex-1">
            <span className="block text-[0.65625rem] font-semibold uppercase tracking-[.18em] text-primary-text">Today · still to do</span>
            <span className="mt-0.5 block text-[1rem] font-semibold leading-tight">{todo.name}</span>
            <span className="block text-[0.8125rem] text-muted-foreground">{circuitCardLine(todo) ?? planSummary(todo)}</span>
          </span>
          <button type="button" data-testid="own-today-start" className="min-h-11 shrink-0 rounded-full px-5 text-[0.875rem] font-semibold" style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
            onClick={() => start(todo)}>Start</button>
        </div>
      )}
      {planStop && <p role="alert" className="text-[0.8125rem] text-[color:var(--role-warn-text)]">{planStop}</p>}
      {done && (
        <button type="button" data-testid="own-today-done" onClick={() => setOpen(done)} className="flex min-h-[60px] items-center gap-3 rounded-2xl bg-card px-4 py-3 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-[0.65625rem] font-semibold uppercase tracking-[.18em] text-primary-text">Your workout · done</span>
            <span className="mt-0.5 block text-[1rem] font-semibold leading-tight">{done.name}</span>
            <span className="block text-[0.8125rem] text-muted-foreground" data-testid="own-day-summary">{ownLine(done)}</span>
          </span>
          <span className="shrink-0 text-[0.8125rem] font-semibold text-primary-text">Open</span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      )}
      {now.map(w => (
        <button key={w.id} type="button" data-testid="own-day-workout" data-finished="false" onClick={() => setOpen(w)}
          className="flex min-h-[68px] items-center gap-3 rounded-2xl bg-card px-4 py-3 text-left"
          style={{ border: '1px solid rgba(var(--glow-rgb), .45)' }}>
          <span className="min-w-0 flex-1">
            <span className="block text-[0.65625rem] font-semibold uppercase tracking-[.18em] text-primary-text">Your workout · in progress</span>
            <span className="mt-0.5 block truncate text-[1rem] font-semibold">{w.name || 'My workout'}</span>
            <span className="block text-[0.8125rem] text-muted-foreground" data-testid="own-day-summary">{circuitCardLine(w) ?? ownWorkoutSummary(w)}</span>
          </span>
          <span className="shrink-0 rounded-full px-4 py-2 text-[0.875rem] font-semibold" style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}>Continue</span>
        </button>
      ))}
      {open && (
        <Suspense fallback={null}>
          <OwnWorkoutSheet
            profileId={profileId}
            workout={open}
            dayLabel={dayLabelFor(today, true)}
            weekNumber={weekNumber}
            dayName={weekdayOf(today)}
            markDayDone={!planHasSession}
            equipmentAccess={equipmentAccess}
            profile={profile}
            exclusions={exclusions}
            onClose={() => setOpen(null)}
          />
        </Suspense>
      )}
    </div>
  )
}

/**
 * THE CARDIO WORKOUT THAT IS OPEN NOW, AT THE TOP OF EXERCISE (27 Nov 2026): recording, ended and waiting for its
 * effort, or just logged. At the top whatever day is showing, because it is happening now and End must never be a
 * scroll away under a lifting day's exercises. Nothing at all, and nothing downloaded, when no recording has been
 * open on this visit.
 */
export function ActiveCardio({ profileId, today, profile }: { profileId: string | undefined; today: string; profile?: UserProfile | null }) {
  const recording = useRecording()
  // Stays true after it is logged, so the summary of what was saved stays until he taps Done.
  const [seen, setSeen] = useState(false)
  useEffect(() => { if (recording) setSeen(true) }, [recording])
  if (!profileId || !(recording || seen)) return null
  return (
    <Suspense fallback={null}>
      <RecordActivityCard profileId={profileId} date={today}
        body={{ weightKg: profile?.weight_kg ?? null, age: profile?.age ?? null, gender: profile?.gender === 'male' || profile?.gender === 'female' ? profile.gender : null }}
        zoneFallback={profile} noHeartBands={zonesBarred(profile?.health_conditions)} />
    </Suspense>
  )
}

/** What a workout's row says of it: a circuit's score once it has one, else its shape; else what was logged. */
function ownLine(w: OwnWorkout): string {
  return w.scoreLine ? `Done · ${w.scoreLine}` : circuitCardLine(w) ?? ownWorkoutSummary(w)
}

function weekdayOf(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })
}

function dayLabelFor(date: string, isToday: boolean): string {
  const d = shortDateLabel(date)
  return isToday ? `Today · ${d}` : d
}
