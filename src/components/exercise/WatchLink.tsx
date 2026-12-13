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
// ---------------------------------------------------------------------------
import { effortFromRpe } from '@/lib/lift-effort'
import { useEffect, useRef, useState } from 'react'
import { watchKg, watchTodayPayload, watchNowFrom, waitingWatchSets, subscribeWatchSets, dropWatchSets, pendingWatchFinish, type WatchRow, type WatchSet, type WatchDay } from '@/lib/watch-session'
import { tickForWatchSet, watchSetNeedsFill, deleteForWatchUndo } from '@/lib/watch-ticks'
import { useZoneBasisRead, type ZoneFallback } from '@/hooks/useZoneBasis'
import { readNextSet } from '@/lib/next-set-label'
import type { WatchCardio } from '@/lib/planned-rounds'
import { watchRampFor, type WatchRampHeld } from '@/lib/watch-ramp'
import type { ExerciseSetLog } from '@/lib/types'
import { useActiveSession } from '@/hooks/useActiveSession'
import { armWatchPress, noteWatchSaved, noteWatchStart, pendingWatchStart, phoneRestForWatch, phoneStartForWatch, watchSavedIds, watchStartStep, WATCH_START } from '@/lib/watch-sync'

/** The phone's own words for the three answers (coach-voice effortLabel). */
const EFFORT_WORDS = { easy: 'Too easy', right: 'About right', hard: 'Too hard' } as const

type NeedYou = { set: WatchSet; why: 'typed' | 'missing' | 'refused' | 'undo' | 'effort' }

/** Types a value into one of the list's boxes as a person would, so the row's own state takes it. */
function typeInto(id: string | undefined, value: string): boolean {
  const el = id ? document.getElementById(id) as HTMLInputElement | null : null
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  if (!el || !setter) return false
  setter.call(el, value)
  el.dispatchEvent(new Event('input', { bubbles: true }))
  return true
}

export default function WatchLink({ rows, cardio, days, listEl, today, logs, title, profileId, zoneFallback, noZones, finished = false }: {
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
}) {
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
  useEffect(() => {
    const s = pendingWatchStart()
    const step = watchStartStep(s, today, status, rows.length > 0)
    if (step === 'start' && s) { noteWatchStart(null); startSessionAt(new Date(s.startedAt).toISOString()) }
    else if (step === 'drop') noteWatchStart(null)
  }, [today, status, rows.length, startTick, startSessionAt])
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
    const work = dayLogs.filter(l => (l.exercise_id ? l.exercise_id === r.id : l.exercise_name === r.name) && !l.is_warmup && !(l.drop_index ?? 0))
    const last = work.length >= r.sets && work.length > 0 ? work.reduce((a, b) => (b.set_number > a.set_number ? b : a)) : null
    return last ? { ...r, felt: effortFromRpe(last.rpe) } : r
  }
  // A WORKOUT THE WATCH ENDED reaches the watch as ended (the lead's review of W8, item 2), while this phone's own Finish
  // waits for Exercise to be open: never a start for the watch to follow again.
  const [endedOnWatch, setEndedOnWatch] = useState(() => pendingWatchFinish()?.date === today)
  useEffect(() => { const f = () => setEndedOnWatch(pendingWatchFinish()?.date === today); f(); return subscribeWatchSets(f) }, [today])
  const payload = watchTodayPayload({ date: today, title, estimatedMax: zoneScale === undefined ? undefined : zoneScale?.maxBpm ?? null, restingBpm: zoneScale?.restingBpm ?? null,
    rows: rows.map(r => withFelt(withRamp(r, todayLogs, { draft: setDraft, extras: extraSetsFor }), todayLogs)), cardio, days: days?.map(d => ({ ...d, rows: d.rows.map(r => withRamp(r, [])) })), now, finished: finished || endedOnWatch,
    acked: savedTick >= 0 ? watchSavedIds(today) : [], rest: phoneRestForWatch(restEndsAt, restTotalMs, restLabel),
    started: phoneStartForWatch(status, startedAtIso, endedOnWatch) })
  useEffect(() => {
    if (payload) void import('@/lib/watch-bridge').then(m => m.publishToday(payload)).catch(() => {})
  }, [payload])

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
    if (!listEl || sets.length === 0) { setNeedYou([]); return }
    // An answer from an earlier day that never landed stays until he dismisses it (the lead's M5): never dropped silently.
    dropWatchSets(sets.filter(x => x.date < today && !x.effort).map(x => x.id))
    const t = setTimeout(() => {
      const waiting: NeedYou[] = []
      const done: string[] = []
      let acted = false
      const todays = sets.filter(x => x.date === today)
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
        // AN UNDO: the receipt's delete, pressed twice (delete, then confirm); done once no saved set of that number is left.
        if (w.undo) {
          if (done.includes(w.id)) continue
          const del = deleteForWatchUndo(listEl, w)
          const found = tickForWatchSet(listEl, w)
          if (!del) {
            if ('opener' in found && !acted && !opened.current.has(w.id)) { opened.current.add(w.id); found.opener.click(); acted = true; setTimeout(() => setRecheck(n => n + 1), 700) }
            else if (!('state' in found && found.state === 'saved')) done.push(w.id)
            else waiting.push({ set: w, why: 'undo' })
            continue
          }
          const tries = deletes.current.get(w.id) ?? 0
          if (tries >= 3) { waiting.push({ set: w, why: 'undo' }); continue }
          if (!acted) { deletes.current.set(w.id, tries + 1); del.click(); acted = true; setTimeout(() => setRecheck(n => n + 1), 700) }
          continue
        }
        if (done.includes(w.id)) continue
        const sameAs = (u: WatchSet) => u.exerciseId === w.exerciseId && u.setNumber === w.setNumber && !!u.warmup === !!w.warmup
        // UNDONE ON THE WATCH BEFORE IT REACHED THE LIST: never pressed, so the set and its undo simply go together.
        // Pressed already: it is (or is being) saved, so this set is done and the undo deletes it from the list.
        const undoneLater = todays.find(u => u.undo && u.at >= w.at && sameAs(u))
        if (undoneLater) {
          if (pressed.current.has(w.id)) done.push(w.id)
          else done.push(w.id, undoneLater.id)
          continue
        }
        // A set logged again after an undo waits until the undo has taken the old one off.
        if (todays.some(u => u.undo && u.at <= w.at && sameAs(u))) continue
        // A ROW WHOSE WEIGHT IS STILL HIS TO FILL (a first session, F8: set 2 on) takes the weight the watch SHOWED for
        // it when he sent none, so a tick on the watch is never a silent no-op (the lead's review of e6b989f, S6). He saw
        // that number and left it; − / + on the watch sends his own.
        const probe = tickForWatchSet(listEl, w)
        const shownRow = rows.find(r => (w.exerciseId ? r.id === w.exerciseId : r.name === w.name))
        const shownKg = shownRow ? watchKg(shownRow) : null
        const ws = 'state' in probe && probe.state === 'typed' && w.kg == null && shownKg != null && !w.warmup ? { ...w, kg: shownKg } : w
        const found = ws === w ? probe : tickForWatchSet(listEl, ws)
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
        if (pressed.current.has(w.id)) { waiting.push({ set: w, why: 'refused' }); continue }
        // His numbers into the row's boxes first; pressed only once the tick reads them back.
        const need = watchSetNeedsFill(found.tick, ws)
        if (need) {
          if (filled.current.has(w.id)) { waiting.push({ set: w, why: 'refused' }); continue }
          if (!acted) {
            filled.current.add(w.id)
            if (need.reps != null) typeInto(found.tick.dataset.nextRepsBox, need.reps)
            if (need.kg != null) typeInto(found.tick.dataset.nextWeightBox, need.kg)
            acted = true; setTimeout(() => setRecheck(n => n + 1), 400)
          }
          continue
        }
        // THE REST THIS TICK STARTS IS THE WATCH'S (10 Dec 2026): it ends where the watch's does (watch-sync.ts).
        if (!acted) { pressed.current.add(w.id); if (!w.warmup) armWatchPress(w.name); found.tick.click(); acted = true; setTimeout(() => setRecheck(n => n + 1), 1500) }
      }
      for (const w of sets) if (w.effort && w.date < today) waiting.push({ set: w, why: 'effort' })
      // SAVED HERE, SAID TO THE WATCH (10 Dec 2026): the ids ride with today's session; the watch stops waiting on them.
      const savedToday = done.filter(id => sets.some(x => x.id === id && x.date === today))
      if (savedToday.length) { noteWatchSaved(today, savedToday); setSavedTick(n => n + 1) }
      dropWatchSets(done)
      setNeedYou(waiting)
    }, 400)
    return () => clearTimeout(t)
  }, [listEl, sets, today, logs, recheck])

  if (needYou.length === 0) return null
  // A FINISH WAITING ON THESE (the lead's review S6): the watch ended the workout, and it finishes here once each is
  // saved or dismissed.
  const finishWaits = pendingWatchFinish()?.date === today && needYou.some(n => n.why !== 'effort' && n.set.date === today)
  return (
    <div className="space-y-1 rounded-xl px-3 py-2 text-[0.8125rem] text-muted-foreground bg-[color:var(--surface-raised)]" data-testid="watch-sets-waiting" role="status">
      {finishWaits && <p data-testid="watch-finish-waits">Your watch ended the workout. It finishes here once these are saved or dismissed.</p>}
      {needYou.map(({ set, why }) => (
        <div key={set.id} className="flex min-h-11 items-center justify-between gap-2" data-watch-set={`${set.name}:${set.setNumber}`}>
          <span className="min-w-0">
            {why === 'effort'
              ? <>Your watch&rsquo;s &lsquo;{EFFORT_WORDS[set.effort ?? 'right']}&rsquo; for {set.name}{set.date < today ? ' (an earlier day)' : ''} didn&rsquo;t save.{set.date < today ? '' : ' Tap it under the lift.'}</>
              : why === 'undo'
              ? <>Undone on your watch: {set.warmup ? 'warm-up' : 'set'} {set.setNumber} of {set.name}. Delete it here.</>
              : <>From your watch: {set.warmup ? 'warm-up' : 'set'} {set.setNumber} of {set.name}{' '}
                {why === 'typed' ? 'needs its weight typed here.' : why === 'missing' ? 'isn’t on today’s list.' : 'didn’t save. Tap its tick to save it.'}</>}
          </span>
          <button type="button" className="shrink-0 min-h-11 px-2 text-xs font-semibold text-primary-text" onClick={() => dropWatchSets([set.id])}>Dismiss</button>
        </div>
      ))}
    </div>
  )
}
