// ---------------------------------------------------------------------------
// THE WATCH'S PART OF TODAY'S EXERCISE LIST (27 Nov 2026; his vision: "On a weight workout see 'next exercise 3x10
// bench press @100kg' then start rest from watch, start next set"; docs/plans/watch-app.md W3). Its own download, the
// phone app only.
//
// 1. Sends the watch today's session: the rows this list draws (TodayPanel builds them with today's weights).
// 2. Saves each set ticked on the watch with THIS LIST'S OWN TICK, one at a time and each pressed once, opening the
//    row first when it is closed (a closed row draws no ticks): the weight, the checks, the rest and the record are the
//    phone's. A set it cannot save in one tap is said here with Dismiss, never guessed.
// 3. (27 Nov 2026, his "Adjust reps and weight") a set done differently on the watch fills the row's own boxes with
//    his reps and weight first, and is pressed only once the tick reads his numbers back; an "Undo set N" on the watch
//    deletes that set with the receipt's own delete (asked twice, as the list asks).
// 4. (23 Dec 2026) EACH SET ONCE, UNDER ITS OWN ID (watch-placed.ts): one whose row is taken goes to the lift's first open
//    row, and is never let go because a set of that number is there. An earlier day's are watch-late.ts's.
// ---------------------------------------------------------------------------
import { effortFromRpe } from '@/lib/lift-effort'
import { useEffect, useRef, useState } from 'react'
import { watchKg, watchTodayPayload, watchNowFrom, waitingWatchSets, subscribeWatchSets, dropWatchSets, doneNumbers, pendingWatchFinish, type WatchRow, type WatchSet, type WatchDay } from '@/lib/watch-session'
import { tickForWatchSet, tickNumber, watchSetNeedsFill, deleteForWatchUndo } from '@/lib/watch-ticks'
import { useZoneBasisRead, type ZoneFallback } from '@/hooks/useZoneBasis'
import { readNextSet } from '@/lib/next-set-label'
import type { WatchCardio } from '@/lib/planned-rounds'
import { watchRampFor, type WatchRampHeld } from '@/lib/watch-ramp'
import type { ExerciseSetLog } from '@/lib/types'
import { useActiveSession } from '@/hooks/useActiveSession'
import { armWatchPress, rowTakenOff, stampWatchPress, noteWatchStart, pendingWatchStart, phoneRestForWatch, phoneStartForWatch, watchStartStep, WATCH_START } from '@/lib/watch-sync'
import { noteWatchSaved, watchSavedIds } from '@/lib/watch-saved'
import type { WatchOwnToday } from '@/lib/watch-own'
import { isOwnWatchSet, ownWatchSetStep, ownWorkoutStartedOnWatch } from '@/lib/watch-own-sets'
import { loadOwnWorkouts, saveOwnWorkout } from '@/lib/own-workout'
import { ownPlans } from '@/lib/own-workout-plans'
import { getExerciseId } from '@/lib/exercise-db'
import { getAppNow } from '@/lib/dev-clock'
import { noteWatchFinish, heldElsewhereLine } from '@/lib/watch-session'
import { dismissWatchSets, heldAlready, heldWatchIds, letGoOfRow, onItsRow, placedWatchSet, placeWatchSet, rowToUndo, takenBack, watchSetTime } from '@/lib/watch-placed'
import { watchAccountTag } from '@/lib/watch-account'
import type { UserProfile } from '@/lib/types'

/** The set numbers in use for a lift. */
const numbersOf = (logs: readonly ExerciseSetLog[], id: string) => logs.filter(l => (l.exercise_id ?? getExerciseId(l.exercise_name)) === id).map(l => l.set_number)

/** The phone's own words for the three answers (coach-voice effortLabel). */
const EFFORT_WORDS = { easy: 'Too easy', right: 'About right', hard: 'Too hard' } as const

type NeedYou = { set: WatchSet; why: 'typed' | 'missing' | 'refused' | 'undo' | 'effort' | 'full'; say?: string }

/** Types a value into one of the list's boxes as a person would, so the row's own state takes it. */
function typeInto(id: string | undefined, value: string): boolean {
  const el = id ? document.getElementById(id) as HTMLInputElement | null : null
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  if (!el || !setter) return false
  setter.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
}

rowTakenOff.tell = letGoOfRow

export default function WatchLink({ rows, cardio, days, listEl, today, logs, title, profileId, zoneFallback, noZones, finished = false, own, profile, weekNumber = null, ownMarksDay = false }: {
  rows: WatchRow[]
  /** Today's planned cardio session, for the watch to run (rounds or minutes). */
  cardio?: WatchCardio | null
  /** The sessions of the days ahead (the strip's), so the watch has them with the phone in the locker. */
  days?: readonly WatchDay[]
  listEl: HTMLElement | null
  today: string
  /** Today's sets: a change is the moment to look again. */
  logs: unknown
  title: string
  /** Whose zone scale to send (useZoneBasis: the same maximum and resting rate as every other zone reader, B5). */
  profileId: string | null | undefined
  /** The profile the phone holds in memory: with no signal, the zones come from its age as before B5. */
  zoneFallback?: ZoneFallback | null
  /** A health condition is ticked: the watch shows heart rate, never a zone (the phone's own rule). */
  noZones: boolean
  /** Today's session is finished on the phone: the watch ends its weights workout. */
  finished?: boolean
  /**
   * HIS OWN WORKOUT TODAY (WA1, watch-own.ts): 'instead' sends it alone (the plan's rows above are not today's),
   * 'alongside' sends it after the plan's session. Its sets are saved by its own tick, never by this list's.
   */
  own?: WatchOwnToday | null
  /** For the hard stops on numbers changed on the watch (ownPlanHardStop). */
  profile?: UserProfile | null
  weekNumber?: number | null
  /** Finishing his workout marks the day trained (a day with no session of the plan's: OwnWorkoutDay's own rule). */
  ownMarksDay?: boolean
}) {
  const ownMode = own?.mode ?? 'none'
  const instead = ownMode === 'instead' && !!own
  // THE PHONE'S NEXT SET, read off the list's own Log set facts and kept as text so a redraw that changes nothing sends
  // nothing (his gym report 27 Nov 2026: the watch and phone named different lifts and numbers).
  // NEVER A SCALE THE PHONE HAS NOT READ (the lead's review 1b): while reading, or a failed read with nothing in memory,
  // the field is left out and the watch keeps its last good one. Off or a condition sends "no zones" on purpose.
  const zoneRead = useZoneBasisRead(profileId, today, !noZones, zoneFallback)
  const zoneScale = zoneRead.state === 'reading' || zoneRead.state === 'failed' ? undefined : zoneRead.basis
  const [nowJson, setNowJson] = useState('')
  // A BOX TYPED ON THE LIST (Set 1's weight re-works the build-up, rampToward) is a draft, not a log: any change to a
  // tick's facts is the moment to work the build-up out again (the lead's review M1). The payload is text, so a redraw
  // that changes nothing sends nothing.
  const [, setListChanged] = useState(0)
  const { setDraft, extraSetsFor, status, startSessionAt, startedAtIso, restEndsAt, restTotalMs, restLabel } = useActiveSession()
  // A WEIGHTS WORKOUT STARTED ON THE WATCH (his report 10 Dec 2026): today's session starts here, as of the watch's
  // moment, through the session's own start; never over one running or finished, never another day's.
  const [startTick, setStartTick] = useState(0)
  useEffect(() => {
    const on = () => setStartTick(n => n + 1)
    globalThis.addEventListener?.(WATCH_START, on)
    return () => globalThis.removeEventListener?.(WATCH_START, on)
  }, [])
  const session = useActiveSession()
  useEffect(() => {
    const s = pendingWatchStart()
    // HIS OWN WORKOUT IS TODAY'S (WA1): the watch's start begins it, as of the watch's moment, by its own Start's road.
    if (instead && own?.ref && profileId) {
      const ownStep = watchStartStep(s, today, own.started ? 'running' : own.finished ? 'finished' : 'idle', true)
      if (ownStep === 'start' && s) {
        const w = ownWorkoutStartedOnWatch(own.ref, s.startedAt, { today, workouts: loadOwnWorkouts(profileId), plans: ownPlans(profileId), taken: id => numbersOf(session.logs, id) })
        noteWatchStart(null)
        if (w) saveOwnWorkout(profileId, w)
      } else if (ownStep === 'drop') noteWatchStart(null)
      return
    }
    const step = watchStartStep(s, today, status, rows.length > 0)
    if (step === 'start' && s) { noteWatchStart(null); startSessionAt(new Date(s.startedAt).toISOString()) }
    else if (step === 'drop') noteWatchStart(null)
  }, [today, status, rows.length, startTick, startSessionAt, instead, own?.ref, own?.started, own?.finished, profileId])
  // What the phone has saved of the watch's sets, re-read whenever the list saves one.
  const [savedTick, setSavedTick] = useState(0)
  useEffect(() => {
    if (!listEl) return
    const read = () => { setNowJson(JSON.stringify(watchNowFrom(readNextSet(listEl), rows))); setListChanged(n => n + 1) }
    read()
    const watcher = new MutationObserver(read)
    watcher.observe(listEl, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-next-set', 'data-next-reps', 'data-next-weight', 'data-set-tick'] })
    return () => watcher.disconnect()
  }, [listEl, rows])
  const now = nowJson ? (JSON.parse(nowJson) as ReturnType<typeof watchNowFrom>) : null
  // THE BUILD-UP (his gym report 1 Dec 2026: "deadlifts went straight to my working sets on the watch"): each row's
  // warm-up rows from the row the tab draws, today's warm-up logs counted; a day ahead's with none done.
  const withRamp = (r: WatchRow, dayLogs: ExerciseSetLog[], held?: WatchRampHeld): WatchRow => (r.rampFrom ? { ...r, ...watchRampFor(r.rampFrom, dayLogs, r.id, r.restSeconds, held) } : r)
  const todayLogs = Array.isArray(logs) ? (logs as ExerciseSetLog[]) : []
  // THE ANSWER THE PHONE HOLDS for a lift it asks about (the lead's M5 follow-up): the last working set's effort once
  // every set is in, so the watch can say when its own has not landed. Worked out here, off the first paint.
  const withFelt = (r: WatchRow, dayLogs: ExerciseSetLog[]): WatchRow => {
    if (!r.askEffort) return r
    const work = dayLogs.filter(l => (l.exercise_id ? l.exercise_id === r.id : l.exercise_name === r.name) && !l.is_warmup && !l.circuit && !(l.drop_index ?? 0))
    const last = work.length >= r.sets && work.length > 0 ? work.reduce((a, b) => (b.set_number > a.set_number ? b : a)) : null
    return last ? { ...r, felt: effortFromRpe(last.rpe) } : r
  }
  // A WORKOUT THE WATCH ENDED reaches the watch as ended (the lead's review of W8, item 2), while this phone's own Finish
  // waits for Exercise to be open: never a start for the watch to follow again.
  const [endedOnWatch, setEndedOnWatch] = useState(() => pendingWatchFinish()?.date === today)
  useEffect(() => { const f = () => setEndedOnWatch(pendingWatchFinish()?.date === today); f(); return subscribeWatchSets(f) }, [today])
  const planRows = rows.map(r => withFelt(withRamp(r, todayLogs, { draft: setDraft, extras: extraSetsFor }), todayLogs))
  const payload = watchTodayPayload({ date: today, title: instead ? own!.name : title, estimatedMax: zoneScale === undefined ? undefined : zoneScale?.maxBpm ?? null, restingBpm: zoneScale?.restingBpm ?? null,
    // HIS OWN WORKOUT (WA1): alone when it is today's, after the plan's session when it is as well as.
    rows: instead ? own!.rows : ownMode === 'alongside' ? [...planRows, ...own!.rows] : planRows,
    cardio: instead ? null : cardio, circuit: own?.circuit ?? null,
    days: days?.map(d => ({ ...d, rows: d.rows.map(r => withRamp(r, [])) })), now: instead ? null : now,
    finished: instead ? own!.finished || endedOnWatch : finished || endedOnWatch,
    // Read off the sets the counts above are made of, so a set is named the moment it is counted, never before or after.
    acked: savedTick >= 0 ? [...new Set([...watchSavedIds(today), ...heldWatchIds(today, [...todayLogs, ...(own?.done ?? [])])])] : [], rest: phoneRestForWatch(restEndsAt, restTotalMs, restLabel),
    started: instead ? (endedOnWatch ? null : own!.started) : phoneStartForWatch(status, startedAtIso, endedOnWatch),
    // WHOSE SESSION THIS IS (W9): the watch stamps the sets logged against it with this profile, never another.
    sex: profile?.gender === 'female' ? 'female' : 'male',
    ...(profileId ? { account: watchAccountTag(profileId) } : {}) })
  useEffect(() => {
    if (payload) void import('@/lib/watch-bridge').then(m => m.publishToday(payload)).catch(() => {})
  }, [payload])

  // THE WATCH'S SETS FOR ANOTHER PROFILE ON THIS PHONE (W9): kept, never saved here, and said.
  const [held, setHeld] = useState(0)
  useEffect(() => {
    let gone = false
    const read = () => { void import('@/lib/watch-bridge').then(m => { if (!gone) setHeld(m.watchSetsHeldElsewhere()) }).catch(() => {}) }
    read()
    globalThis.addEventListener?.('fitplan-watch-held', read)
    return () => { gone = true; globalThis.removeEventListener?.('fitplan-watch-held', read) }
  }, [])
  const [sets, setSets] = useState<WatchSet[]>(() => waitingWatchSets())
  useEffect(() => subscribeWatchSets(() => setSets(waitingWatchSets())), [])
  const pressed = useRef(new Set<string>())
  const effortTries = useRef(new Map<string, number>())
  const opened = useRef(new Set<string>())
  const filled = useRef(new Set<string>())
  const deletes = useRef(new Map<string, number>())
  // A press the tick did not take changes nothing watched here, so it looks again a moment later.
  const [recheck, setRecheck] = useState(0)
  const [needYou, setNeedYou] = useState<NeedYou[]>([])
  useEffect(() => {
    if (sets.length === 0) { setNeedYou([]); return }
    // NO SESSION OF THE PLAN'S HERE TODAY (moved away, a rest day): its sets have no list to go to, and that is said.
    if (!listEl) { setNeedYou(rows.length ? [] : sets.filter(x => x.date === today && !x.undo && !x.effort && !isOwnWatchSet(x)).map(set => ({ set, why: 'missing' }))); return }
    const t = setTimeout(() => {
      const waiting: NeedYou[] = []
      const done: string[] = []
      let acted = false
      // HIS OWN WORKOUT'S SETS are saved by its own tick (the effect below), never by this list's.
      const todays = sets.filter(x => x.date === today && !isOwnWatchSet(x))
      for (const w of todays) {
        // "HOW DID THAT FEEL?" FROM THE WATCH (W-C 6): that lift's own answer button, pressed once (saved where the
        // phone's tap is). It waits until the lift's last set is saved and the question is drawn; done once it reads pressed.
        if (w.effort) {
          // THAT LIFT, by its name AND id (the lead's S3), on today's list only (todays).
          const sameLift = (u: WatchSet) => u.name === w.name && (!u.exerciseId || !w.exerciseId || u.exerciseId === w.exerciseId)
          const btn = [...listEl.querySelectorAll<HTMLElement>('[data-exercise-name]')]
            .filter(r => r.dataset.exerciseName === w.name && (!r.dataset.exerciseId || !w.exerciseId || r.dataset.exerciseId === w.exerciseId))
            .map(r => r.querySelector<HTMLElement>(`[data-testid="lift-effort"] [data-effort="${w.effort}"]`)).find(Boolean)
          const later = todays.some(u => u.effort && sameLift(u) && u.at > w.at)
          if (later || btn?.getAttribute('aria-pressed') === 'true') { done.push(w.id); continue }
          // ONLY ONCE EVERY SET OF THAT LIFT FROM THE WATCH IS SAVED (S1): the answer belongs on the last saved set. A
          // set that needs him holds the answer too, and the screen says so (M5).
          const blockers = todays.filter(u => !u.effort && !u.undo && sameLift(u) && !done.includes(u.id))
          if (blockers.length) { if (blockers.some(b => waiting.some(x => x.set.id === b.id))) waiting.push({ set: w, why: 'effort' }); continue }
          // PRESSED UNTIL THE BUTTON SAYS SO (the lead's M5): a press that did not take is tried again, a few times,
          // then said on the screen for him to tap.
          const tries = effortTries.current.get(w.id) ?? 0
          if (tries >= 3) { waiting.push({ set: w, why: 'effort' }); continue }
          if (btn && !acted) { effortTries.current.set(w.id, tries + 1); btn.click(); acted = true; setTimeout(() => setRecheck(n => n + 1), 700) }
          continue
        }
        const sameLift = (u: WatchSet) => u.exerciseId === w.exerciseId && !!u.warmup === !!w.warmup
        // AN UNDO: the receipt's delete, pressed twice (delete, then confirm); done once its set's row has gone.
        if (w.undo) {
          if (done.includes(w.id)) continue
          const row = rowToUndo(w, todayLogs)
          if (row == null) { done.push(w.id); continue }
          const del = deleteForWatchUndo(listEl, { ...w, setNumber: row })
          if (!del) {
            const found = tickForWatchSet(listEl, w)
            if ('opener' in found && !acted && !opened.current.has(w.id)) { opened.current.add(w.id); found.opener.click(); acted = true; setTimeout(() => setRecheck(n => n + 1), 700) }
            else if (!acted) waiting.push({ set: w, why: 'undo' })
            continue
          }
          const tries = deletes.current.get(w.id) ?? 0
          if (tries >= 3) { waiting.push({ set: w, why: 'undo' }); continue }
          if (!acted) { placeWatchSet(w, row); deletes.current.set(w.id, tries + 1); del.click(); acted = true; setTimeout(() => setRecheck(n => n + 1), 700) }
          continue
        }
        if (done.includes(w.id)) continue
        // WHAT HE SAW ON THE WATCH IS WHAT IS SAVED (23 Dec 2026), changed or not. An older watch sends only what he changed;
        // a row whose weight is still his to fill then takes the weight it was shown (the lead's review of e6b989f, S6).
        const asSeen = { ...w, ...doneNumbers(w) }
        // SAVED UNDER ITS OWN ID: its row is there.
        const at = placedWatchSet(w.id)
        if (heldAlready(w, todayLogs, asSeen.reps, asSeen.kg)) { done.push(w.id); continue }
        // UNDONE ON THE WATCH BEFORE IT REACHED THE LIST: no row of its own, so the set and its undo simply go together.
        const undoneLater = takenBack(w, todays)
        if (undoneLater) { done.push(w.id, undoneLater.id); continue }
        // A set logged after an undo waits until the undo has taken its row off.
        if (todays.some(u => u.undo && u.at <= w.at && sameLift(u) && !done.includes(u.id))) continue
        const shownRow = rows.find(r => (w.exerciseId ? r.id === w.exerciseId : r.name === w.name))
        const probe = tickForWatchSet(listEl, asSeen)
        const shownKg = shownRow ? watchKg(shownRow) : null
        const ws = 'state' in probe && probe.state === 'typed' && shownKg != null && !w.warmup ? { ...asSeen, kg: shownKg } : asSeen
        const found = ws === asSeen ? probe : tickForWatchSet(listEl, ws)
        if ('state' in found) {
          if (found.state === 'saved') done.push(w.id)
          else waiting.push({ set: w, why: found.state })
          continue
        }
        if ('opener' in found) {
          // A CLOSED ROW WITH A FOLDED BUILD-UP NEEDS TWO OPENINGS FOR ONE WATCH SET (the lead's review S2): the row's
          // header, then the fold. Each is pressed once, keyed by which it is.
          const key = `${w.id}#${found.fold ? 'fold' : 'row'}`
          if (!acted && !opened.current.has(key)) { opened.current.add(key); found.opener.click(); acted = true; setTimeout(() => setRecheck(n => n + 1), 700) }
          else if (opened.current.has(key) && !acted) waiting.push({ set: w, why: 'refused' })
          continue
        }
        // The row its question stood on went to another set (watch-placed.ts): it asks again, on a row of its own.
        if (at && !at.setNumber) { pressed.current.delete(w.id); for (const k of filled.current) if (k.startsWith(w.id)) filled.current.delete(k) }
        if (pressed.current.has(w.id)) { waiting.push({ set: w, why: 'refused' }); continue }
        // His numbers into the row's boxes first; pressed only once the tick reads them back.
        const need = watchSetNeedsFill(found.tick, ws)
        if (need) {
          // Once for each row: his own tick there can take the row between the filling and the press, and this set the next one.
          const box = `${w.id}#${found.tick.dataset.nextSet}`
          if (filled.current.has(box)) { waiting.push({ set: w, why: 'refused' }); continue }
          // A BELT'S WEIGHT he saw, on a row left at bodyweight here: its BW switch goes off, then its box is filled.
          if (need.belt) {
            const bw = document.getElementById(found.tick.dataset.nextWeightBox ?? '')?.parentElement?.querySelector<HTMLElement>('[aria-label="Toggle bodyweight"]')
            if (!bw) { waiting.push({ set: w, why: 'refused' }); continue }
            if (!acted) { bw.click(); acted = true; setTimeout(() => setRecheck(n => n + 1), 400) }
            continue
          }
          if (!acted) {
            filled.current.add(box)
            if (need.reps != null) typeInto(found.tick.dataset.nextRepsBox, need.reps)
            if (need.kg != null) typeInto(found.tick.dataset.nextWeightBox, need.kg)
            acted = true; setTimeout(() => setRecheck(n => n + 1), 400)
          }
          continue
        }
        // THE REST THIS TICK STARTS IS THE WATCH'S (10 Dec 2026): it ends where the watch's does (watch-sync.ts).
        if (!acted) { placeWatchSet(w, tickNumber(found.tick) ?? w.setNumber); pressed.current.add(w.id); if (!w.warmup) armWatchPress(w.name); stampWatchPress(w.name, watchSetTime(w)); found.tick.click(); acted = true; setTimeout(() => setRecheck(n => n + 1), 1500) }
      }
      // SAVED HERE, SAID TO THE WATCH (10 Dec 2026): the ids ride with today's session; the watch stops waiting on them.
      const savedToday = done.filter(id => sets.some(x => x.id === id && x.date === today))
      if (savedToday.length) { noteWatchSaved(today, savedToday); setSavedTick(n => n + 1) }
      dropWatchSets(done)
      setNeedYou(waiting)
    }, 400)
    return () => clearTimeout(t)
  }, [listEl, sets, today, logs, recheck])

  // "Add a set to save it": the row he adds changes nothing watched above, so the list itself is watched while one waits.
  const full = needYou.some(n => n.why === 'full')
  useEffect(() => {
    if (!listEl || !full) return
    const o = new MutationObserver(() => setRecheck(n => n + 1))
    o.observe(listEl, { childList: true, subtree: true })
    return () => o.disconnect()
  }, [listEl, full])

  // A SET FROM THE WATCH FOR HIS OWN WORKOUT (WA1, watch-own-sets.ts): its own tick, into that workout, once each. A
  // set that cannot be saved (a stop, a missing weight) waits here with the reason, never guessed.
  const [ownNeed, setOwnNeed] = useState<NeedYou[]>([])
  const ownSets = sets.filter(x => x.date === today && isOwnWatchSet(x))
  // Looked at again when his workout itself changes: a set waiting for a row goes in once he adds one or takes one off.
  const ownKey = `${ownSets.map(x => x.id).join(',')}|${ownSets.length ? own?.rows.map(r => `${r.sets}/${r.done}`).join() : ''}`
  useEffect(() => {
    if (!profileId || ownSets.length === 0) { setOwnNeed([]); return }
    const waiting: NeedYou[] = []
    const done: string[] = []
    let saved = false
    // The day's sets with the ones saved in this very pass: two of one lift arriving together never take one number.
    const fresh = [...session.logs]
    for (const w of ownSets) {
      if (done.includes(w.id)) continue // an Undo gone with the set it names: on its own it would take another off
      const step = ownWatchSetStep(w, {
        profileId, today, nowIso: getAppNow(profileId).toISOString(), workouts: loadOwnWorkouts(profileId), plans: ownPlans(profileId),
        profile, weekNumber, day: new Date(`${today}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' }),
        logOwnSet: input => { const l = session.logOwnSet(input); if (l) fresh.push(l); return l }, deleteSet: session.deleteSet, taken: id => numbersOf(fresh, id), logs: fresh,
      })
      // Taken back before it could be saved: the two go together.
      const undo = step.done ? undefined : takenBack(w, ownSets)
      if (undo) { done.push(w.id, undo.id); continue }
      if (step.done) {
        if (step.workout && !saveOwnWorkout(profileId, step.workout)) { waiting.push({ set: w, why: 'refused', say: "From your watch: couldn't keep it on this phone. Tap its tick in your workout." }); continue }
        if (step.workout) saved = true
        done.push(w.id)
      } else waiting.push({ set: w, why: step.why, say: step.say })
    }
    if (saved) session.refresh()
    if (done.length) { noteWatchSaved(today, done); setSavedTick(n => n + 1); dropWatchSets(done) }
    setOwnNeed(waiting)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, today, ownKey])

  // ENDED ON THE WATCH WHILE HIS OWN WORKOUT IS TODAY'S (WA1): his workout finishes at the watch's time, once every set
  // the watch sent for it is saved, by its own Finish's road (the finish time, and the day marked trained on a day with
  // no session of the plan's). The plan's session is not touched.
  useEffect(() => {
    if (!instead || !own?.ref || !profileId) return
    const f = pendingWatchFinish()
    if (!f || f.date !== today || ownSets.some(x => !x.effort && !x.warmup)) return
    const w = loadOwnWorkouts(profileId).find(x => x.date === today && (x.planId ?? x.id) === own.ref)
    noteWatchFinish(null)
    if (!w || w.finishedAtIso) return
    const endedIso = new Date(Math.min(f.endedAt, Date.now())).toISOString()
    saveOwnWorkout(profileId, { ...w, finishedAtIso: endedIso })
    if (ownMarksDay) void Promise.all([import('@/lib/set-log-store'), import('@/lib/daily-tracking')])
      .then(async ([a, b]) => b.markSessionCompleted(await a.ensureSessionSynced(profileId, today), new Date(endedIso))).catch(() => {})
    session.refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instead, own?.ref, profileId, today, ownKey, endedOnWatch])

  const shown = [...needYou, ...ownNeed]
  if (shown.length === 0 && held === 0) return null
  // A FINISH WAITING ON THESE (the lead's review S6): the watch ended the workout, and it finishes here once each is
  // saved or dismissed.
  const finishWaits = pendingWatchFinish()?.date === today && shown.some(n => n.why !== 'effort' && n.set.date === today)
  return (
    <div className="space-y-1 rounded-xl px-3 py-2 text-[0.8125rem] text-muted-foreground bg-[color:var(--surface-raised)]" data-testid="watch-sets-waiting" role="status">
      {held > 0 && <p data-testid="watch-held-elsewhere">{heldElsewhereLine(held)}</p>}
      {finishWaits && <p data-testid="watch-finish-waits">Your watch ended the workout. It finishes here once these are saved or dismissed.</p>}
      {shown.map(({ set, why, say }) => (
        <div key={set.id} className="flex min-h-11 items-center justify-between gap-2" data-watch-set={`${set.name}:${set.setNumber}`}>
          <span className="min-w-0">
            {say ? say : why === 'effort'
              ? <>Your watch&rsquo;s &lsquo;{EFFORT_WORDS[set.effort ?? 'right']}&rsquo; for {set.name} didn&rsquo;t save. Tap it under the lift.</>
              : why === 'undo'
              ? <>Undone on your watch: {set.warmup ? 'warm-up' : 'set'} {rowToUndo(set, todayLogs) ?? set.setNumber} of {set.name}. Delete it here.</>
              : <>From your watch: {set.warmup ? 'warm-up' : 'set'} {set.setNumber} of {set.name}{' '}
                {why === 'full' ? 'didn’t save: every set of it is already logged here. Add a set to save it.' : why === 'typed' ? 'needs its weight typed here.' : why === 'missing' ? 'isn’t on today’s list.' : 'didn’t save. Tap its tick to save it.'}</>}
          </span>
          <button type="button" className="shrink-0 min-h-11 px-2 text-xs font-semibold text-primary-text" onClick={() => { dismissWatchSets(today, [set.id]); setSavedTick(n => n + 1) }}>Dismiss</button>
        </div>
      ))}
    </div>
  )
}
