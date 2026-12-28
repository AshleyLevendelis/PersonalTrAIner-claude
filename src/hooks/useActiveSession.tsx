// ---------------------------------------------------------------------------
// The one state owner for "what session is live right now" (LAYOUT-DESIGN.md
// §5.2 / D6 / F3). Nothing by this name existed before this phase.
//
// P1 shipped identity (frozen once, never re-derived per render — F3),
// `logs` + `setsFor` as the sole read model, a thin write facade
// (`logSet`/`deleteSet`) around set-log-store, and a deadline-anchored rest
// facade backed by the persisted session record.
//
// P2 adds `ghosts`/`loadGhosts` (the one getLastSessionSets fetcher now —
// SetLogger's own per-instance effect and the bulk-log path's ad hoc call
// both die in the same commit SetGrid ships, per F1) and the off-plan
// declaration facade. Cursor, drafts, order, PRs and everything else the
// full design's schema lists still arrive with P3 — shipping them now
// would be unread, forkable state.
//
// `liveWeek` here has NO setter exposed to any component (D8) — it is
// stamped once from `getSessionDateContext` + `getActiveMesocycleWeek` and
// only re-stamped when the identity INPUTS change (profile, dev overrides,
// plan creation date, total weeks), never by user interaction. Browsing a
// different week is a separate, view-local concern from P2 onward.
// ---------------------------------------------------------------------------

import { endBudget, TimedOut } from '@/lib/time-limit'
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useDeadlineTick } from './useDeadlineTick'
import type { RestNext } from '@/lib/session-next'
import { restForStart, rowTakenOff, watchPressTime, WATCH_REST } from '@/lib/watch-sync'
import { getAppNow, getSessionDateContext } from '@/lib/dev-clock'
import { getActiveMesocycleWeek } from '@/lib/calculations'
import {
  saveSet, deleteSet, retryFailedSet, getSetsForDate, readSetsForDate, getLocalSetsForDate, subscribeSetLogView, flushPending,
  getLastSessionSets, initSetLogStore, ensureSessionSynced, type SaveSetInput,
} from '@/lib/set-log-store'
import { refreshPRCacheFromDB, getPRBaseline, isPRCacheLoaded, type PRRecord } from '@/lib/pr-engine'
import { markSessionCompleted, isSessionClosedOn } from '@/lib/daily-tracking'
import { subscribeOwnWorkouts, closeOwnWorkoutsWhileHeld } from '@/lib/own-workout'
import { readRecording } from '@/lib/recording-store'
import { isWalkName } from '@/lib/gp-hold'
import { gpHoldSayById } from '@/lib/gp-hold-now'
import { isPlanSet, withOwnMarks } from '@/lib/own-day'
import { isOwnNumber } from '@/lib/circuit-sets'
import { filterLoggableSets, trainingMinutes } from '@/lib/session-derive'
import {
  getActiveSessionRecord,
  saveActiveSessionRecord,
  getMostRecentActiveSessionRecord,
  isSessionStale,
  sessionStartStamp,
  type ActiveSessionRecord,
} from '@/lib/active-session-store'
import type { ExerciseSetLog } from '@/lib/types'

export interface ActiveSessionIdentity {
  profileId: string | undefined
  /** YYYY-MM-DD, local calendar date. Frozen with dayName/liveWeek — see the module doc comment. */
  date: string
  dayName: string
  liveWeek: number
}

export interface RestState {
  restEndsAt: string | null
  restLabel: string | null
  /** Milliseconds remaining, recomputed on every tick/visibilitychange/focus — negative once the rest has overrun. Null when no rest is running. */
  restRemainingMs: number | null
  /** The set number to jump to once this rest completes (setNumber + 1 of the exercise it was started for), or null when the completed set was that exercise's last — nothing on this exercise to jump to. */
  restTargetSetNumber: number | null
  /** The rest's original/total duration in ms — a fill-bar's denominator. Null when no rest is running. */
  restTotalMs: number | null
  /** What the rest leads into (session-next.ts), when whoever started it knew. */
  restNext: RestNext | null
}

/** A pending "focus this specific set's input" request — set by BottomDock's
 * finished-rest tap, consumed by the matching ExerciseRow once it
 * expands and its SetGrid has painted. Transient (not persisted): a stale
 * focus request surviving a reload has no meaning. */
export interface SetFocusRequest {
  exerciseName: string
  /** Null: go to the lift itself (the next one, whose first row may be a warm-up). */
  setNumber: number | null
  warmup?: boolean
}

/** The result of finishSession — the raw materials TodayPanel composes into
 * a SessionSummary/PR list/progression preview. useActiveSession stays
 * plan-agnostic (§5.5) — it does not build the summary itself. */
export interface FinishSessionResult {
  startedAtIso: string
  finishedAtIso: string
  /** Every lift's record from before this session's day — what "a personal best today" is measured against. */
  prBaseline: Record<string, PRRecord>
  /**
   * True when Finish was tapped with no working set logged. The session was
   * NOT marked completed on the server — see finishSession — so the day
   * stays open, and TodayPanel says so instead of showing a summary of
   * nothing.
   */
  nothingLogged?: boolean
  /**
   * True when the sets are saved but the session's completed stamp did not
   * reach the server. The local session IS finished — never trap someone in a
   * running session over a network failure — but the dialog says so rather
   * than showing an unqualified "Session complete", and the marker on the
   * record makes the next mount or foreground-return retry it.
   */
  serverCloseFailed?: boolean
}

/**
 * WHERE TODAY'S SETS STAND WITH THE SERVER — H20, 9 Oct 2026.
 *
 *   loading — a read is in flight and none has come back yet. `logs` is
 *             already whatever this phone knows, so nothing is blank.
 *   loaded  — the server answered. An empty `logs` means nothing is logged.
 *   failed  — the read could not reach the server. `logs` is the phone's own
 *             copy, and the hook keeps trying.
 *
 * Before this there was `logs: []` and a `ready` flag no session component
 * read, so loading, failed and empty were the same pixels: "0 logged".
 */
export type SetsLoadState = 'loading' | 'loaded' | 'failed'

export interface ActiveSessionValue extends ActiveSessionIdentity, RestState {
  /** True once the first read of the day has SETTLED — answered or failed. Not a claim that the server was reached; that is `loadState`. */
  ready: boolean
  loadState: SetsLoadState
  /**
   * False only when this phone has never had an answer for today — nothing
   * from the server now, nothing remembered. A count drawn then is a guess,
   * and the row says "checking" instead of "0 logged".
   */
  setsKnown: boolean
  logs: ExerciseSetLog[]
  setsFor: (exerciseId: string, exerciseName?: string) => ExerciseSetLog[]
  refresh: () => void
  logSet: (input: SaveSetInput) => ExerciseSetLog | null
  /**
   * A SET OF HIS OWN WORKOUT (own-workout.ts, 25 Nov 2026): the same one write path, without opening the plan's
   * session. His own workout is a separate workout, so ticking one of its sets must never start the plan's clock or
   * mark the plan's session running. Refused sets open nothing, as with logSet.
   */
  logOwnSet: (input: SaveSetInput) => ExerciseSetLog | null
  /**
   * THE TOUR'S SET IS PRACTICE (his ruling 17 Nov 2026, "Practice, then removed"): sets logged between beginPractice and
   * endPractice are taken back off when the tour moves on, and a session the practice opened goes back to not started.
   */
  beginPractice: () => void
  endPractice: () => void
  deleteSet: typeof deleteSet
  /** Send a set the server refused again — the Retry on a row marked "didn't save". Raw store function, like deleteSet. */
  retrySet: typeof retryFailedSet
  /** 'idle' before any session activity today; 'running' from an explicit
   * Start tap OR the first logged set (forgiving-by-design); 'finished'
   * after an explicit Finish tap or a silent stale auto-close. */
  status: 'idle' | 'running' | 'finished'
  startedAtIso: string | null
  /** Null when it started, else why it may not (waiting for a GP). */
  startSession: () => string | null
  /** Starts today's session as of an earlier moment (a weights workout started on the watch, 10 Dec 2026). */
  startSessionAt: (atIso: string) => void
  finishSession: (at?: { finishedAtIso?: string; startedAtIso?: string }) => Promise<FinishSessionResult | null>
  startRest: (label: string, durationSeconds: number, targetSetNumber?: number, next?: RestNext | null) => void
  adjustRest: (deltaSeconds: number) => void
  dismissRest: () => void
  requestedSetFocus: SetFocusRequest | null
  requestSetFocus: (request: SetFocusRequest) => void
  clearSetFocusRequest: () => void
  /** Cached previous-session sets for one exercise — call loadGhosts once (e.g. on mount) then read via ghosts(exerciseId); empty array until it resolves. The one fetcher app-wide now (was duplicated between SetLogger and the bulk-log path). */
  ghosts: (exerciseId: string) => ExerciseSetLog[]
  loadGhosts: (exerciseId: string) => void
  declaredOffPlan: string[]
  declareOffPlan: (name: string) => void
  undeclareOffPlan: (name: string) => void
  /**
   * Typed-but-not-yet-logged set values, and hand-added set rows (audit
   * §6.3). Kept here rather than in SetGrid's own state so they survive a
   * reload or a backgrounded tab mid-session.
   */
  setDraft: (exerciseId: string, setNumber: number) => SetDraft | undefined
  /** Which ramp-up steps are ticked for this exercise today. A place-keeper, never a log. */
  /** Areas she said felt tight before today's session — drives the extra warm-up drills. */
  tightAreas: string[]
  setTightAreas: (areas: string[]) => void
  saveSetDraft: (exerciseId: string, setNumber: number, draft: SetDraft) => void
  clearSetDrafts: (exerciseId: string) => void
  extraSetsFor: (exerciseId: string) => number[]
  setExtraSets: (exerciseId: string, setNumbers: number[]) => void
}

/** One set row's in-progress values, exactly as typed — strings, because "" and "0" are different things to a half-filled box. */
export interface SetDraft {
  weight: string
  reps: string
  isBodyweight: boolean
}

const ActiveSessionContext = createContext<ActiveSessionValue | null>(null)

export function useActiveSession(): ActiveSessionValue {
  const ctx = useContext(ActiveSessionContext)
  if (!ctx) throw new Error('useActiveSession must be used within an ActiveSessionProvider')
  return ctx
}

export interface ActiveSessionProviderProps {
  profileId: string | undefined
  planCreatedAt: string | undefined
  totalWeeks: number
  devOverrideWeek: number | null
  devOverrideDay: string | null
  /** Bumped by external log sources (chat, dev seeding) to trigger a refetch — same signal `logsVersion` was already used for. */
  refreshToken?: number
  /** He is waiting for a GP (gp-hold.ts): a workout already running is finished where it stands. */
  gpHeld?: boolean
  children: React.ReactNode
}

/** How often a session finished offline knocks again while the app stays open (its close is one small write). */
const UNCLOSED_RETRY_MS = 20_000
/** Fired on the window when a session finished offline has been marked finished on the server. */
export const SESSION_CLOSE_SYNCED_EVENT = 'session-close-synced'

/** The server took the close (a retry, or a Finish's write that landed after its limit): the marker goes, the summary is told. */
function closeSynced(profileId: string, date: string): void {
  const fresh = getActiveSessionRecord(profileId, date)
  if (fresh) saveActiveSessionRecord({ ...fresh, serverCloseFailedAt: undefined, serverCloseMinutes: undefined })
  // Said once, for the one line on screen that claimed otherwise: the summary's "hasn't synced yet" (10 Nov 2026).
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_CLOSE_SYNCED_EVENT))
}
/**
 * HOW LONG "REST DONE" STAYS (his report 22 Dec 2026: "when the rest timer has finished the message sits awkwardly in the
 * middle of the screen until I dismiss it"). Ten seconds of the app being LOOKED AT, then it goes by itself: long enough
 * to read across a gym, short enough that nobody has to clear it. The seconds count only while the app is on screen, so
 * a rest that ended with the phone in a pocket is still shown on the way back; past five minutes it is old news and is
 * not shown at all.
 */
export const REST_DONE_SEEN_MS = 10 * 1000
export const REST_OVERRUN_GRACE_MS = 5 * 60 * 1000

/**
 * Has this finished rest said its piece? One rule for the restore path, the live tick and the ten seconds: those
 * disagreeing is how a rest comes back after a reload that the running app had already taken down.
 * `seenMs`: how long "Rest done" has been on a screen being looked at.
 */
export function isRestOverrunExpired(restEndsAt: string, nowMs: number, seenMs = 0): boolean {
  const endsMs = new Date(restEndsAt).getTime()
  if (!Number.isFinite(endsMs)) return true
  if (nowMs < endsMs) return false
  return seenMs >= REST_DONE_SEEN_MS || nowMs - endsMs > REST_OVERRUN_GRACE_MS
}

/**
 * Are these the same rows, in the same state? The store announces every queue
 * change — three or four per logged set — and most of them leave the day as it
 * was. Without this each one would hand React a new array and re-render every
 * row of the session for nothing.
 */
function sameRows(a: ExerciseSetLog[], b: ExerciseSetLog[]): boolean {
  if (a === b) return true
  if (a.length !== b.length) return false
  return JSON.stringify(a) === JSON.stringify(b)
}

/** The store's delete; the watch's record of where its sets are lets go of the row (WatchLink.tsx). */
const takeOffSet: typeof deleteSet = p => { if (!p.dropIndex) rowTakenOff.tell?.(p.date, p.exerciseId, p.setNumber, p.isWarmup); deleteSet(p) }

export function ActiveSessionProvider({
  profileId,
  planCreatedAt,
  totalWeeks,
  devOverrideWeek,
  devOverrideDay,
  refreshToken,
  gpHeld = false,
  children,
}: ActiveSessionProviderProps) {
  // Single init call for the whole app (was ExercisePlan.tsx:872, re-run on
  // every day change even though the store is idempotent) — moved to the
  // one place that owns the session lifecycle.
  useEffect(() => {
    initSetLogStore()
  }, [])

  // Initial PR cache load — the in-memory cache is empty until this
  // resolves. Kept alongside identity change so switching profiles doesn't
  // read a stale userId's records; refresh() below keeps it current after
  // every mutation surface (log, delete, chat-logged sets).
  useEffect(() => {
    if (profileId) refreshPRCacheFromDB(profileId).catch(console.error)
  }, [profileId])

  /**
   * The calendar day the app is living in, re-read only when it is SAFE to.
   *
   * Identity below is memoised so the day cannot change under a running
   * session — dev-clock.ts's documented hazard, and a real one: re-deriving on
   * every render would split one workout into two the moment midnight passed.
   * But its dependencies are profile and plan facts, none of which change at
   * midnight, so the stamp never moved at all. In a session left open across a
   * day boundary the Exercise tab kept yesterday's date and day name for as
   * long as the tab lived, while every fresh caller of getSessionDateContext —
   * the coach's context among them — read the real one.
   *
   * Ashley saw both at once on 7 Sep 2026: the Exercise tab headed
   * "TODAY · MONDAY" with the session logged, and the coach one minute later
   * saying "we're on for Tuesday's session today... you logged your first
   * session yesterday". Two todays, and the sets go in under whichever one
   * this hook is holding.
   *
   * So the stamp is refreshed on a real day change, and ONLY while no session
   * is running: the hazard the freeze exists for is preserved exactly, and the
   * staleness it caused is not. Checked on foreground and on a slow interval,
   * because a phone left on the Exercise tab overnight never re-mounts.
   */
  const [dayStamp, setDayStamp] = useState(() => getSessionDateContext(profileId))
  const statusRef = useRef<'idle' | 'running' | 'finished'>('idle')

  useEffect(() => {
    if (!profileId) return
    const check = () => {
      // A running session owns the date it started on, whatever the clock now
      // says. Finishing it releases the hold at the next check.
      if (statusRef.current === 'running') return
      const fresh = getSessionDateContext(profileId)
      setDayStamp(prev => (prev.date === fresh.date && prev.day === fresh.day ? prev : fresh))
    }
    check()
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    // A minute is far finer than the thing being watched and costs a string
    // comparison; the point is that a phone sitting on this tab notices.
    const timer = setInterval(check, 60_000)
    return () => { document.removeEventListener('visibilitychange', onVisible); clearInterval(timer) }
  }, [profileId])

  // Identity: stamped from dayStamp above, so it re-stamps when the day
  // genuinely turns over and at no other time — never re-derived from a fresh
  // clock read on every render (dev-clock.ts's documented hazard: a mid-workout
  // day rollover would otherwise silently split one session into two).
  const identity = useMemo<ActiveSessionIdentity>(() => {
    if (!profileId) return { profileId: undefined, date: '', dayName: '', liveWeek: 1 }
    return {
      profileId,
      date: dayStamp.date,
      dayName: devOverrideDay ?? dayStamp.day,
      liveWeek: devOverrideWeek ?? getActiveMesocycleWeek(planCreatedAt, getAppNow(profileId), totalWeeks),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, devOverrideWeek, devOverrideDay, planCreatedAt, totalWeeks, dayStamp])

  // SEEDED FROM THE PHONE, NOT FROM NOTHING. `[]` here was the first frame of
  // the "0 logged" bug: a reload drew an empty session and held it for as long
  // as the first read took — and on a dead connection the client retries a
  // read three times before it will admit failure, about seven seconds.
  const [heldLogs, setLogs] = useState<ExerciseSetLog[]>(() => (profileId ? getLocalSetsForDate(profileId, dayStamp.date).rows : []))
  // WHOSE EACH SET IS (own-day.ts), said on the row once for every reader: his own workout's are never the plan's.
  const [ownAt, setOwnAt] = useState(0)
  useEffect(() => subscribeOwnWorkouts(() => setOwnAt(n => n + 1)), [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const logs = useMemo(() => withOwnMarks(profileId, heldLogs), [profileId, heldLogs, ownAt])
  const [setsKnown, setSetsKnown] = useState<boolean>(() => (profileId ? getLocalSetsForDate(profileId, dayStamp.date).lastKnown : false))
  const [loadState, setLoadState] = useState<SetsLoadState>('loading')
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState<'idle' | 'running' | 'finished'>('idle')
  // Mirrored into a ref so the day-rollover check above can read it without
  // depending on it — the check must not re-subscribe every time a session
  // starts or ends.
  useEffect(() => { statusRef.current = status }, [status])
  const [startedAtIso, setStartedAtIso] = useState<string | null>(null)
  const [tightAreas, setTightAreasState] = useState<string[]>([])
  /**
   * THE EXTRA ROWS ARE REACT STATE, NOT JUST A STORED FIELD — 17 Sep 2026.
   *
   * This used to live only in the persisted record, read back through
   * currentRecord() on each render. Nothing subscribes to that store, so
   * "Add Set" wrote the row and the screen did not change: the new box
   * appeared later, whenever something unrelated re-rendered the card. Found
   * in the browser, invisible from the source — the write succeeded, the
   * value was correct, and the button read as dead on a phone. The ramp
   * ticks above solved the identical problem with a state mirror; this is
   * that, and the record stays the durable copy for a reload mid-session.
   * (The ramp ticks it was copied from are gone — Ashley's 17 Sep ruling
   * replaced them with real rows — but the pattern they proved is why this
   * one works.)
   */
  const [extraSets, setExtraSetsState] = useState<Record<string, number[]>>({})

  // Hydrate status/startedAtIso from the persisted record on identity
  // change — same pattern restEndsAt already uses below.
  useEffect(() => {
    if (!identity.profileId || !identity.date) {
      setStatus('idle')
      setStartedAtIso(null)
      return
    }
    const record = getActiveSessionRecord(identity.profileId, identity.date)
    setStatus(record?.status ?? 'idle')
    // NO RECORD ON THIS PHONE IS NOT "NOT STARTED": the server may already hold today's session closed (another phone,
    // cleared storage). Then the day reads finished, so Start is never offered on it (isSessionClosedOn). Only while
    // nothing here has started meanwhile: a tap on Start in the gap wins.
    if (!record) {
      const { profileId, date } = identity
      void isSessionClosedOn(profileId, date).then(closed => {
        if (closed && statusRef.current === 'idle' && !getActiveSessionRecord(profileId, date)) setStatus('finished')
      })
    }
    setStartedAtIso(record?.startedAtIso ?? null)
    setTightAreasState(record?.tightAreas ?? [])
    setExtraSetsState(record?.extraSets ?? {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.profileId, identity.date])

  // Which day the screen is on, for a read that comes back after it has moved.
  const dayKeyRef = useRef('')
  const readSeqRef = useRef(0)
  const appliedSeqRef = useRef(0)
  const loadStateRef = useRef<SetsLoadState>('loading')

  /**
   * The day as this phone knows it, applied with no request. Runs on every
   * change the store announces — a tick, a delete, a set that has just saved,
   * one the server refused, the phone coming back online — so a row's
   * "waiting to send" clears itself, and a tick shows at once instead of
   * after the read it used to wait for.
   */
  const applyLocal = useCallback(() => {
    if (!identity.profileId || !identity.date) return
    const local = getLocalSetsForDate(identity.profileId, identity.date)
    setLogs(prev => (sameRows(prev, local.rows) ? prev : local.rows))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.profileId, identity.date])

  const refresh = useCallback(() => {
    if (!identity.profileId || !identity.date) return
    const forDay = `${identity.profileId}|${identity.date}`
    const mine = ++readSeqRef.current
    // readSetsForDate never rejects: a read that cannot reach the server comes
    // back as `source: 'cache'` with the phone's own copy, and THAT is what
    // stops a failed read wiping the screen. It used to resolve to the unsent
    // queue alone, and setLogs took it at its word.
    void readSetsForDate(identity.profileId, identity.date).then(read => {
      if (dayKeyRef.current !== forDay) return          // the day moved on while this was in flight
      if (mine < appliedSeqRef.current) return          // a later read has already answered
      appliedSeqRef.current = mine
      const reached = read.source === 'server'
      // THE PHONE'S MARKS AS THEY STAND NOW, NOT AS THEY STOOD WHEN THE READ SETTLED (13 Dec 2026, verify:sets-reconnect
      // §4): a set the server refused in the moments between the read's answer and this line was drawn "didn't save" by
      // applyLocal, and the read's older copy then put it back to "saving" with no Retry, for good. The read has just
      // written its answer as the day's last-known rows, so the local view over it is the same answer with today's marks.
      const local = reached && identity.profileId ? getLocalSetsForDate(identity.profileId, identity.date) : null
      const rows = local?.lastKnown ? local.rows : read.rows
      setLogs(prev => (sameRows(prev, rows) ? prev : rows))
      setSetsKnown(read.lastKnown)
      // Back in touch after a failure: send what was waiting NOW rather than
      // whenever the queue's own backoff next comes round (up to a minute).
      if (reached && loadStateRef.current === 'failed') void flushPending()
      loadStateRef.current = reached ? 'loaded' : 'failed'
      setLoadState(loadStateRef.current)
      setReady(true)
    })
    // refresh() is the one place every mutation surface (logSet, a manual
    // deleteSet+refresh pairing, chat-logged sets via refreshToken) already
    // converges on — piggybacking the PR cache's DB refresh here means a
    // deleted/undone set evicts and a chat-logged set ingests, without a
    // second signal to wire up per call site.
    refreshPRCacheFromDB(identity.profileId).catch(console.error)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.profileId, identity.date])

  useEffect(() => {
    dayKeyRef.current = `${identity.profileId ?? ''}|${identity.date}`
    setReady(false)
    loadStateRef.current = 'loading'
    setLoadState('loading')
    // The new day's own copy, straight away — never the last day's rows, and
    // never a blank while the read is out.
    const local = identity.profileId && identity.date
      ? getLocalSetsForDate(identity.profileId, identity.date)
      : { rows: [], lastKnown: false }
    setLogs(prev => (sameRows(prev, local.rows) ? prev : local.rows))
    setSetsKnown(local.lastKnown)
    refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.profileId, identity.date])

  useEffect(() => subscribeSetLogView(applyLocal), [applyLocal])

  // KEEP TRYING WHILE THE READ IS FAILING. Nothing else would: the queue's own
  // retry only runs while a set is waiting, and a phone on a dead connection
  // never fires `online` because it never knew it was offline. One clock per
  // outage — 3s, then 6, 12, 24, then every 30 — that a tick or a flapping
  // signal cannot push back, and an immediate try when the phone does notice
  // it is back or the app returns to the foreground.
  useEffect(() => {
    if (loadState !== 'failed') return
    let round = 0
    let timer: ReturnType<typeof setTimeout>
    const schedule = () => {
      timer = setTimeout(() => { round += 1; refresh(); schedule() }, Math.min(30_000, 3_000 * 2 ** round))
    }
    schedule()
    const onOnline = () => refresh()
    const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [loadState, refresh])

  useEffect(() => {
    if (refreshToken != null && refreshToken > 0) refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshToken])

  const setsFor = useCallback(
    (exerciseId: string, exerciseName?: string) => filterLoggableSets(logs, exerciseId, exerciseName),
    [logs],
  )

  // --- Ghosts (F1: the one getLastSessionSets fetcher for the session view,
  // replacing SetLogger's own per-instance effect and the bulk-log path's
  // ad hoc call) -----------------------------------------------------------
  const [ghostsMap, setGhostsMap] = useState<Record<string, ExerciseSetLog[]>>({})
  const loadedGhostKeysRef = useRef<Set<string>>(new Set())

  // A new session day invalidates every cached ghost — "last session before
  // X" changes when X does.
  useEffect(() => {
    loadedGhostKeysRef.current = new Set()
    setGhostsMap({})
  }, [identity.date])

  const loadGhosts = useCallback((exerciseId: string) => {
    if (!identity.profileId || !identity.date) return
    const key = `${identity.date}:${exerciseId}`
    if (loadedGhostKeysRef.current.has(key)) return
    loadedGhostKeysRef.current.add(key)
    getLastSessionSets(identity.profileId, exerciseId, identity.date)
      // LAST TIME ON HIS OWN WORKOUT IS SET 1, 2, 3 HERE: its numbers are its own (circuit-sets.ts), and a box looks for its own.
      .then(rows => rows.every(r => isOwnNumber(r.set_number)) ? [...rows].sort((a, b) => a.set_number - b.set_number).map((r, i) => ({ ...r, set_number: i + 1 })) : rows)
      .then(rows => setGhostsMap(prev => ({ ...prev, [exerciseId]: rows })))
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.profileId, identity.date])

  const ghosts = useCallback((exerciseId: string) => ghostsMap[exerciseId] ?? [], [ghostsMap])

  // --- Off-plan declarations (§1.7 H) — persisted so a declared-but-not-yet-
  // logged extra lift survives a reload. Detection (chat-logged / swapped-
  // away work) is computed by the caller from `logs` + the day's plan —
  // this hook stays plan-agnostic (§5.5 ownership boundary).
  const [declaredOffPlan, setDeclaredOffPlan] = useState<string[]>([])

  useEffect(() => {
    if (!identity.profileId || !identity.date) return
    const record = getActiveSessionRecord(identity.profileId, identity.date)
    setDeclaredOffPlan(record?.declaredOffPlan ?? [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.profileId, identity.date])

  // Every persist call merges onto the existing record rather than
  // constructing a fresh one — persistRest and persistDeclaredOffPlan write
  // different slices of the same record, and neither may clobber the
  // other's fields (a rest started after declaring off-plan work must not
  // wipe declaredOffPlan, and vice versa).
  const patchRecord = useCallback((patch: Partial<ActiveSessionRecord>) => {
    if (!identity.profileId || !identity.date) return
    const existing = getActiveSessionRecord(identity.profileId, identity.date)
    const now = getAppNow(identity.profileId).toISOString()
    // SPREAD the existing record, don't re-enumerate its fields.
    //
    // This used to list the fields to carry forward by hand, and had already
    // fallen behind: prSnapshotAtStart was missing from the list, so the PR
    // baseline captured at startSession was wiped by the very next patch —
    // starting a rest timer was enough. finishSession then read it back as
    // {} and built the session summary by diffing today's lifts against no
    // baseline at all.
    //
    // A hand-maintained carry-forward list is a rule that has to be updated
    // every time the record grows, in a file whose own header says later
    // phases will grow it. Spreading makes forgetting impossible, which is
    // the only version of this that survives the next field.
    saveActiveSessionRecord({
      ...(existing ?? {}),
      profileId: identity.profileId,
      date: identity.date,
      dayName: identity.dayName,
      liveWeek: identity.liveWeek,
      // A NOTE IS NOT A START. This defaulted to `running` with a start time
      // of now, so typing one digit, answering "anything feeling tight?" or
      // adding a row quietly opened a session in storage that the screen did
      // not know about until the next reload. Only sessionStartStamp opens one.
      status: existing?.status ?? 'idle',
      ...patch,
      lastActivityIso: now,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.profileId, identity.date, identity.dayName, identity.liveWeek])

  const practice = useRef<{ wasIdle: boolean; sets: SaveSetInput[] } | null>(null)
  // A SET LOGGED IS THE NEXT THING DONE, so a rest that has finished has nothing left to say. Set below, with the rest.
  const clearFinishedRest = useRef<() => void>(() => {})

  const logOwnSet = useCallback((input: SaveSetInput): ExerciseSetLog | null => {
    const result = saveSet(input)
    if (result) { clearFinishedRest.current(); refresh() }
    return result
  }, [refresh])

  const logSet = useCallback((given: SaveSetInput): ExerciseSetLog | null => {
    const input = { ...given, completedAtIso: given.completedAtIso ?? watchPressTime(given.exerciseName) }
    // A SET WITH HIS OWN WORKOUT'S NUMBER IS THAT WORKOUT'S, whoever writes it back (a chat correction, its Undo): it never
    // starts the plan's session.
    if (isOwnNumber(input.setNumber) && !input.isWarmup) return logOwnSet(input)
    const result = saveSet(input)
    if (result && practice.current) practice.current.sets.push(input)
    // A REFUSED SET OPENS NOTHING. saveSet returns null when the weight is one
    // nobody lifts (set-plausibility.ts) and nothing was written — so marking
    // the session running, reopening a finished one, or refreshing every
    // surface that reads `logs` would all be reacting to a set that does not
    // exist. Ashley's Thursday (see finishSession) is the same lesson from
    // the other end: the app must not record work off an action that logged
    // nothing.
    if (!result) return null
    clearFinishedRest.current()
    // A SET AFTER FINISH IS ADDED TO THE FINISHED SESSION — her ruling 8 Nov 2026, "Add to it" (over reopening it and
    // over asking each time). A forgotten set is a correction, not a new workout: the day stays Done on every screen
    // and its count goes up. It used to reopen the session here while Home went on saying Done.
    if (statusRef.current === 'finished') {
      refresh()
      return result
    }
    // Forgiving by design: a logged set with no session open silently opens
    // one, starting now (there is no earlier moment to recover).
    //
    // THE SAME STAMP THE BUTTON MAKES (sessionStartStamp), and mirrored into
    // state. This wrote the start time to storage only, so the dock's clock —
    // which reads the state — sat on "Session running · 0:00" until a reload.
    if (identity.profileId && identity.date) {
      const stamp = sessionStartStamp(
        getActiveSessionRecord(identity.profileId, identity.date),
        getAppNow(identity.profileId).toISOString(),
        getPRBaseline(identity.profileId, identity.date),
        false,
      )
      patchRecord(stamp)
      setStartedAtIso(stamp.startedAtIso ?? null)
    }
    setStatus('running')
    refresh()
    return result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, patchRecord, logOwnSet, identity.profileId, identity.date])

  // --- Explicit start/finish (Part 1) -----------------------------------
  const startSession = useCallback((atIso?: string): string | null => {
    if (!identity.profileId || !identity.date) return null
    // WAITING FOR A GP (gp-hold.ts): no session starts, from any button, the chat or the watch. A walk has no session to start.
    // The reason comes back, so the button that asked can say it.
    const refused = gpHoldSayById(identity.profileId)
    if (refused) return refused
    // A start from the watch is as of its moment, never later than now (the button passes an event, never a string).
    const appNow = getAppNow(identity.profileId).getTime()
    const at = typeof atIso === 'string' ? Date.parse(atIso) : NaN
    const now = new Date(Number.isFinite(at) && at < appNow ? at : appNow).toISOString()
    const stamp = sessionStartStamp(
      getActiveSessionRecord(identity.profileId, identity.date),
      now,
      getPRBaseline(identity.profileId, identity.date),
      true,
    )
    patchRecord(stamp)
    setStatus('running')
    setStartedAtIso(stamp.startedAtIso ?? null)
    // Stamps the DB row's started_at immediately, even before the first set
    // — same resolver the first-set sync path already uses, no parallel
    // writer. WITH THE DAY AND THE WEEK: the row was inserted here before any
    // set existed, so it carried neither, and history titled a session started
    // with the button "training" where one started by a set said "Thursday".
    void ensureSessionSynced(identity.profileId, identity.date, 'training', {
      startedAt: now, weekNumber: identity.liveWeek, day: identity.dayName,
    }).catch(console.error)
    return null
  }, [identity.profileId, identity.date, identity.dayName, identity.liveWeek, patchRecord])

  const finishSession = useCallback(async (at?: { finishedAtIso?: string; startedAtIso?: string }): Promise<FinishSessionResult | null> => {
    if (!identity.profileId || !identity.date) return null
    const record = getActiveSessionRecord(identity.profileId, identity.date)
    // NEVER A SECOND FINISH (the lead's review): a session already finished keeps the time it finished at.
    if (record?.status === 'finished') return null
    // The moment the workout ended: the tap, or the watch's End (his live session 4 Dec 2026). The watch's start when
    // it began before the phone's (the lead's review S2), and the end never before the start.
    const ms = (iso?: string) => { const t = iso ? Date.parse(iso) : NaN; return Number.isFinite(t) ? t : NaN }
    const startMs = Math.min(...[ms(record?.startedAtIso), ms(at?.startedAtIso)].filter(Number.isFinite))
    const endMs = ms(at?.finishedAtIso)
    const finishedAtIso = Number.isFinite(endMs) ? new Date(Number.isFinite(startMs) ? Math.max(endMs, startMs) : endMs).toISOString() : getAppNow(identity.profileId).toISOString()
    const startedAt = Number.isFinite(startMs) ? new Date(startMs).toISOString() : finishedAtIso
    // NOTHING LOGGED, NOTHING COMPLETED. Ashley's Thursday, 3 Sep 2026: Start
    // and Finish four seconds apart with no set between them — a look at the
    // screen, not a workout — and the day was marked done. The coach then
    // asked how it felt, the strip showed a tick, and marking it a rest day
    // could not undo any of it because a completed session outranks a chosen
    // rest. A session is the sets in it; with none, Finish closes the local
    // session and leaves the day exactly as it was.
    // ONE BUDGET FOR THE WHOLE FINISH (the lead's review of W8, item 6): the day's sets read and the server close share
    // END_PATH_LIMIT_MS, never a limit each (about half a minute on a dead connection).
    const within = endBudget()
    const allSets = await getSetsForDate(identity.profileId, identity.date, { within })
    // A circuit's sets are its score's: a gym session opened and left with only those is not a session trained.
    // Nor is his own workout's: the plan's session closed on a hotel workout's sets (own-day.ts).
    const workingSets = withOwnMarks(identity.profileId, allSets).filter(isPlanSet)
    // THE REST GOES WITH THE SESSION (L16). "Rest complete — ready for set 3?"
    // stayed on every tab after Finish, for up to five minutes: nothing here
    // cleared it, and the dock does not ask whether a session is open. Cleared
    // in state and in the record, on both ways out.
    setRestEndsAt(null); setRestLabel(null); setRestTargetSetNumber(null); setRestTotalMs(null); setRestNext(null)
    const noRest = { restEndsAt: undefined, restLabel: undefined, restTargetSetNumber: undefined, restTotalMs: undefined, restNext: undefined }
    // THE RECORD AS IT STOOD BEFORE TODAY, derived rather than remembered, so
    // it cannot depend on how the session was opened. The copy stamped at the
    // start is the fallback for a phone that never managed to read the sets.
    const prBaseline = isPRCacheLoaded(identity.profileId)
      ? getPRBaseline(identity.profileId, identity.date)
      : record?.prSnapshotAtStart ?? {}
    if (workingSets.length === 0) {
      // AND THE DAY STAYS OPEN, AS THE CARD SAYS (the testers' report, 4 Dec 2026, S2 #7): a local "finished" here drew
      // the day "Done · 0 of 17 sets" and took Start away. The session goes back to not started, as a tour's practice
      // set leaves it: nothing was trained, so today can still be.
      patchRecord({ status: 'idle', startedAtIso: undefined, finishedAtIso: undefined, prSnapshotAtStart: undefined, ...noRest })
      setStatus('idle')
      setStartedAtIso(null)
      return { startedAtIso: startedAt, finishedAtIso, prBaseline, nothingLogged: true }
    }
    let serverCloseFailed = false
    // The explicit tap IS the finish moment — on the app's clock, the same
    // one the sets and the start were stamped with. The duration is the
    // training time the finish card shows, so history says the same, and a retried close writes the same figure.
    const minutes = trainingMinutes(startedAt, allSets.map(s => s.completed_at), finishedAtIso)
    let closing: Promise<unknown> | null = null
    try {
      // A SERVER THAT NEVER ANSWERS (his report 13 Dec 2026, "you can't end your workout"): past the limit it is a
      // close not yet synced, finished here and retried later (retryUnclosedSession), never a Finish that hangs.
      const sessionId = await within(ensureSessionSynced(identity.profileId, identity.date, 'training'))
      closing = markSessionCompleted(sessionId, new Date(finishedAtIso), minutes)
      await within(closing)
    } catch (e) {
      console.error(e)
      serverCloseFailed = true
      // A CLOSE THAT MAY STILL LAND (the lead's review of W8, item 6): it timed out, it did not fail. When it lands, the
      // marker goes and the summary's "hasn't synced yet" is taken back, exactly as a retried close does.
      if (closing && e instanceof TimedOut) {
        const date = identity.date, profileId = identity.profileId
        closing.then(() => closeSynced(profileId, date), () => { /* the marker stays; retried later */ })
      }
    }
    // The local finish happens either way: the tap is the user's decision and
    // a dead connection must not veto it. What changes is that the failure is
    // now RECORDED rather than swallowed — see serverCloseFailedAt.
    patchRecord({ status: 'finished', finishedAtIso, serverCloseFailedAt: serverCloseFailed ? finishedAtIso : undefined, serverCloseMinutes: serverCloseFailed && minutes > 0 ? minutes : undefined, ...noRest })
    setStatus('finished')
    return { startedAtIso: startedAt, finishedAtIso, prBaseline, serverCloseFailed }
  }, [identity.profileId, identity.date, patchRecord])

  /**
   * Finish the server half of a session whose local half already finished.
   *
   * Runs on the same triggers as resolveStaleSession — mount, and every
   * foreground-return — because those are exactly the moments a phone has just
   * got its connection back. Deliberately separate from that function: a stale
   * session is one still RUNNING past its window, this one is already
   * finished and merely unsynced, and folding two different states into one
   * sweep is how a cleanup path comes to close sessions it shouldn't.
   *
   * Silent in both directions. A success needs no announcement (the user was
   * already told it would retry) and a failure just leaves the marker for the
   * next attempt.
   */
  const retryUnclosedSession = useCallback(async (profileId: string) => {
    const record = getMostRecentActiveSessionRecord(profileId)
    if (!record?.serverCloseFailedAt) return
    try {
      const sessionId = await ensureSessionSynced(profileId, record.date, 'training')
      // The finish moment, not now — "now" is whenever the connection came
      // back, which could be the next morning.
      // THE MINUTES THE FINISH WORKED OUT (the lead's review of W8, item 6), never a second figure from a later read.
      await markSessionCompleted(sessionId, new Date(record.finishedAtIso ?? record.serverCloseFailedAt), record.serverCloseMinutes)
    } catch (e) {
      console.error('Retrying a session close failed; will try again next time:', e)
      return
    }
    closeSynced(profileId, record.date)
  }, [])

  // Auto-close a stale "running" session left open past D7's 6h grace
  // window (or one whose date has rolled past "today") — forgiving by
  // design: never left as a zombie, but silently, with no UI shown for a
  // prior run's cleanup. Checked on mount/identity-change and again on
  // foreground-return (the realistic mobile trigger for "backgrounded past
  // the window"), mirroring the rest facade's own resync listener set.
  const resolveStaleSession = useCallback(async (profileId: string, todayDate: string) => {
    const record = getMostRecentActiveSessionRecord(profileId)
    const nowIso = getAppNow(profileId).toISOString()
    if (!record || !isSessionStale(record, nowIso, todayDate)) return
    // Same rule as an explicit Finish: a session that was opened and then
    // abandoned with nothing logged is closed locally and never marked
    // completed on the server.
    const staleSets = await getSetsForDate(profileId, record.date)
    const hadWork = withOwnMarks(profileId, staleSets).some(isPlanSet)
    if (hadWork) {
      try {
        const sessionId = await ensureSessionSynced(profileId, record.date, 'training')
        // NOT "now" — now could be hours later than when the user actually
        // stopped; lastActivityIso is the best-known real finish moment.
        const minutes = trainingMinutes(record.startedAtIso ?? record.lastActivityIso, staleSets.map(s => s.completed_at), record.lastActivityIso)
        await markSessionCompleted(sessionId, new Date(record.lastActivityIso), minutes)
      } catch (e) {
        console.error(e)
      }
    }
    saveActiveSessionRecord({ ...record, status: 'finished', finishedAtIso: record.lastActivityIso })
    if (record.date === todayDate) setStatus('finished')
  }, [])

  useEffect(() => {
    if (!identity.profileId || !identity.date) return
    void resolveStaleSession(identity.profileId, identity.date)
    void retryUnclosedSession(identity.profileId)
  }, [identity.profileId, identity.date, resolveStaleSession, retryUnclosedSession])

  useEffect(() => {
    if (!identity.profileId || !identity.date) return
    const profileId = identity.profileId
    const todayDate = identity.date
    const handler = () => {
      void resolveStaleSession(profileId, todayDate)
      void retryUnclosedSession(profileId)
    }
    document.addEventListener('visibilitychange', handler)
    window.addEventListener('focus', handler)
    window.addEventListener('pageshow', handler)
    // AND WHEN THE SIGNAL COMES BACK WITH THE APP STILL OPEN (Ashley, 10 Nov 2026, a gym with no Wi-Fi). A session
    // finished offline was only ever closed on the next open or return to the app: walk out of the gym with the
    // screen on and the sets synced while the day stayed "not finished" for as long as the app stayed in front.
    // The phone's own "online" event, plus a slow knock while a close is owed, because a connection can come back
    // without that event ever firing (sets-reconnect's whole subject).
    const retryOnly = () => { void retryUnclosedSession(profileId) }
    window.addEventListener('online', retryOnly)
    const knock = window.setInterval(() => {
      if (getMostRecentActiveSessionRecord(profileId)?.serverCloseFailedAt) retryOnly()
    }, UNCLOSED_RETRY_MS)
    return () => {
      document.removeEventListener('visibilitychange', handler)
      window.removeEventListener('focus', handler)
      window.removeEventListener('pageshow', handler)
      window.removeEventListener('online', retryOnly)
      window.clearInterval(knock)
    }
  }, [identity.profileId, identity.date, resolveStaleSession, retryUnclosedSession])

  // --- Set drafts (audit §6.3) ------------------------------------------
  //
  // Read straight from the record on every call rather than mirrored into
  // React state: a draft changes on every keystroke, and a state mirror
  // would re-render the whole session tree per character. The record is a
  // synchronous localStorage read, which is cheap enough to do per row.
  const draftKey = (exerciseId: string, setNumber: number) => `${exerciseId}:${setNumber}`

  const currentRecord = useCallback(() => (
    identity.profileId && identity.date ? getActiveSessionRecord(identity.profileId, identity.date) : null
  ), [identity.profileId, identity.date])

  const setDraft = useCallback((exerciseId: string, setNumber: number): SetDraft | undefined =>
    currentRecord()?.drafts?.[draftKey(exerciseId, setNumber)], [currentRecord])

  const saveSetDraft = useCallback((exerciseId: string, setNumber: number, draft: SetDraft) => {
    const existing = currentRecord()?.drafts ?? {}
    patchRecord({ drafts: { ...existing, [draftKey(exerciseId, setNumber)]: draft } })
  }, [currentRecord, patchRecord])

  /** Called once a set is logged — the typed value has become a real row, and keeping it would resurrect it on the next reload. */
  const clearSetDrafts = useCallback((exerciseId: string) => {
    const existing = currentRecord()?.drafts
    if (!existing) return
    const next = Object.fromEntries(Object.entries(existing).filter(([k]) => !k.startsWith(`${exerciseId}:`)))
    patchRecord({ drafts: next })
  }, [currentRecord, patchRecord])

  const extraSetsFor = useCallback((exerciseId: string): number[] =>
    extraSets[exerciseId] ?? [], [extraSets])

  // Written through in the same tick: somebody answering this is standing in a
  // changing room, and an answer that did not survive a glance at another tab
  // would be worse than not asking.
  const setTightAreas = useCallback((areas: string[]) => {
    setTightAreasState(areas)
    patchRecord({ tightAreas: areas })
  }, [patchRecord])

  const setExtraSets = useCallback((exerciseId: string, setNumbers: number[]) => {
    setExtraSetsState(prev => {
      const updated = { ...prev, [exerciseId]: setNumbers }
      // Written through in the same tick: a reload between sets must find the
      // rows that are on screen.
      patchRecord({ extraSets: updated })
      return updated
    })
  }, [patchRecord])

  const persistDeclaredOffPlan = useCallback((names: string[]) => {
    patchRecord({ declaredOffPlan: names })
  }, [patchRecord])

  const declareOffPlan = useCallback((name: string) => {
    setDeclaredOffPlan(prev => {
      if (prev.includes(name)) return prev
      const next = [...prev, name]
      persistDeclaredOffPlan(next)
      return next
    })
  }, [persistDeclaredOffPlan])

  const undeclareOffPlan = useCallback((name: string) => {
    setDeclaredOffPlan(prev => {
      const next = prev.filter(n => n !== name)
      persistDeclaredOffPlan(next)
      return next
    })
  }, [persistDeclaredOffPlan])

  // --- Rest facade -----------------------------------------------------
  // Deadline-anchored (§3.8): the record stores WHEN the rest ends, never a
  // remaining-seconds counter, so it is correct after backgrounding,
  // throttling, reload, and tab switches — the exact defects
  // RestTimer.tsx's tick-counting had. `restEndsAt`/`restLabel` are read
  // from the persisted record so a reload mid-rest restores the same
  // deadline; `restRemainingMs` is a live tick recomputed on an interval
  // and resynced on visibilitychange/pageshow/focus.
  const [restEndsAt, setRestEndsAt] = useState<string | null>(null)
  const [restLabel, setRestLabel] = useState<string | null>(null)
  const [restTargetSetNumber, setRestTargetSetNumber] = useState<number | null>(null)
  const [restTotalMs, setRestTotalMs] = useState<number | null>(null)
  const [restNext, setRestNext] = useState<RestNext | null>(null)

  // Hydrate rest state from the persisted record when identity resolves —
  // this is what makes the timer survive a reload or a tab switch (the app
  // root never unmounts the provider, so in practice this only matters on
  // a fresh load / hard reload).
  useEffect(() => {
    if (!identity.profileId || !identity.date) return
    const record = getActiveSessionRecord(identity.profileId, identity.date)
    if (!record?.restEndsAt) return
    // A REST THAT ENDED LONG AGO IS NOT A REST. Restoring one unconditionally
    // is how "Rest complete — ready for set 3?" came back the next morning:
    // the deadline is persisted so it survives a reload (which is the whole
    // point mid-rest), and nothing ever expired it. See REST_OVERRUN_GRACE_MS.
    if (isRestOverrunExpired(record.restEndsAt, getAppNow(identity.profileId).getTime())) {
      saveActiveSessionRecord({ ...record, restEndsAt: undefined, restLabel: undefined, restTargetSetNumber: undefined, restTotalMs: undefined, restNext: undefined })
      return
    }
    setRestEndsAt(record.restEndsAt)
    setRestLabel(record.restLabel ?? null)
    setRestTargetSetNumber(record.restTargetSetNumber ?? null)
    setRestTotalMs(record.restTotalMs ?? null)
    setRestNext(record.restNext ?? null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.profileId, identity.date])

  // `next` left out keeps what the rest already leads into (a nudge changes when it ends, never what follows).
  const persistRest = useCallback((endsAt: string | null, label: string | null, targetSetNumber: number | null, totalMs: number | null, next?: RestNext | null) => {
    patchRecord({ restEndsAt: endsAt ?? undefined, restLabel: label ?? undefined, restTargetSetNumber: targetSetNumber ?? undefined, restTotalMs: totalMs ?? undefined, ...(next === undefined ? {} : { restNext: next ?? undefined }) })
  }, [patchRecord])

  const startRest = useCallback((label: string, durationSeconds: number, targetSetNumber?: number, next: RestNext | null = null) => {
    if (!identity.profileId) return
    // A SET FROM THE WATCH RESTS TO THE WATCH'S END (10 Dec 2026, his sync report: the two rests read seconds apart):
    // the tick the Exercise list pressed for it starts the rest the watch started, on this phone's clock, however late
    // the phone saved it. A rest the watch has already finished starts nothing here.
    const fromWatch = restForStart(label, Date.now())
    if (fromWatch && fromWatch.endsAt <= Date.now()) return
    const totalMs = fromWatch ? Math.max(fromWatch.totalMs, 0) || durationSeconds * 1000 : durationSeconds * 1000
    const endsAt = new Date(fromWatch ? fromWatch.endsAt : getAppNow(identity.profileId).getTime() + totalMs).toISOString()
    setRestEndsAt(endsAt)
    setRestLabel(label)
    setRestTargetSetNumber(targetSetNumber ?? null)
    setRestTotalMs(totalMs)
    setRestNext(next)
    persistRest(endsAt, label, targetSetNumber ?? null, totalMs, next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.profileId, persistRest])

  // THE WATCH MOVED ITS REST (a nudge or a skip, 10 Dec 2026): the phone's rest for that lift ends where the watch's
  // now does. One running for another lift is left alone; one not started yet takes it when its set is saved.
  useEffect(() => {
    const on = (ev: Event) => {
      const r = (ev as CustomEvent).detail as { name?: string; endsAt?: number; totalMs?: number } | undefined
      if (!r || typeof r.endsAt !== 'number' || !identity.profileId) return
      const rec = getActiveSessionRecord(identity.profileId, identity.date)
      if (!rec?.restEndsAt || rec.restLabel !== r.name) return
      if (r.endsAt <= Date.now()) {
        setRestEndsAt(null); setRestLabel(null); setRestTargetSetNumber(null); setRestTotalMs(null); setRestNext(null)
        persistRest(null, null, null, null, null)
        return
      }
      const endsAt = new Date(r.endsAt).toISOString()
      const total = typeof r.totalMs === 'number' && r.totalMs > 0 ? r.totalMs : rec.restTotalMs ?? null
      setRestEndsAt(endsAt); setRestTotalMs(total)
      persistRest(endsAt, rec.restLabel ?? null, rec.restTargetSetNumber ?? null, total)
    }
    globalThis.addEventListener?.(WATCH_REST, on)
    return () => globalThis.removeEventListener?.(WATCH_REST, on)
  }, [identity.profileId, identity.date, persistRest])

  const adjustRest = useCallback((deltaSeconds: number) => {
    setRestEndsAt(prev => {
      if (!prev || !identity.profileId) return prev
      const next = new Date(new Date(prev).getTime() + deltaSeconds * 1000).toISOString()
      const nextTotalMs = (restTotalMs ?? 0) + deltaSeconds * 1000
      setRestTotalMs(nextTotalMs)
      persistRest(next, restLabel, restTargetSetNumber, nextTotalMs)
      return next
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity.profileId, persistRest, restLabel, restTargetSetNumber, restTotalMs])

  const dismissRest = useCallback(() => {
    setRestEndsAt(null)
    setRestLabel(null)
    setRestTargetSetNumber(null)
    setRestTotalMs(null)
    setRestNext(null)
    persistRest(null, null, null, null, null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistRest])

  // A SIGN TICKED IN THE MIDDLE OF A WORKOUT (the lead's ruling, 27 Dec 2026): its sets stay, it is finished where it stands and
  // there is nothing to continue. His own workout and a cardio being recorded end the same way; a set his watch sends late
  // is still saved, and closes with it.
  const closingForGp = useRef(false)
  useEffect(() => {
    if (!gpHeld || !identity.profileId) return
    closeOwnWorkoutsWhileHeld(identity.profileId)
    const recorded = readRecording()
    if (recorded && !recorded.endedAt && !isWalkName(recorded.activity)) void import('@/lib/activity-recording').then(m => m.endRecording(getAppNow(identity.profileId))).catch(console.error)
    if (status !== 'running' && restEndsAt) dismissRest()
    if (status !== 'running' || practice.current || closingForGp.current) return
    closingForGp.current = true
    void finishSession().catch(console.error).finally(() => { closingForGp.current = false })
  }, [gpHeld, identity.profileId, status, restEndsAt, dismissRest, finishSession])

  const beginPractice = useCallback(() => {
    if (practice.current) return
    practice.current = { wasIdle: statusRef.current === 'idle', sets: [] }
  }, [])
  const endPractice = useCallback(() => {
    const p = practice.current
    practice.current = null
    if (!p || p.sets.length === 0) return
    for (const set of p.sets) {
      deleteSet({ userId: set.userId, date: set.date, exerciseId: set.exerciseId, setNumber: set.setNumber, isWarmup: set.isWarmup ?? false, dropIndex: set.dropIndex ?? 0 })
    }
    dismissRest()
    // A session the practice set opened goes back to not started: nothing was trained.
    if (p.wasIdle) {
      patchRecord({ status: 'idle', startedAtIso: undefined, finishedAtIso: undefined, prSnapshotAtStart: undefined })
      setStatus('idle')
      setStartedAtIso(null)
    }
    refresh()
  }, [dismissRest, patchRecord, refresh])

  // Tick + resync, extracted to useDeadlineTick (shared with the standalone
  // stopwatch/lap/round timers) — the DISPLAYED value is always
  // `restEndsAt - now`, recomputed fresh each tick, never from the tick
  // counter itself, so a throttled/missed tick only delays the redraw.
  // On the rest's own second (10 Dec 2026): the phone and the watch change second together (watch-sync.ts).
  const restTick = useDeadlineTick(!!restEndsAt, 1000, restEndsAt ? new Date(restEndsAt).getTime() : null)

  const restRemainingMs = useMemo(() => {
    if (!restEndsAt || !identity.profileId) return null
    void restTick
    return new Date(restEndsAt).getTime() - getAppNow(identity.profileId).getTime()
  }, [restEndsAt, restTick, identity.profileId])

  const restOver = restRemainingMs != null && restRemainingMs <= 0
  clearFinishedRest.current = () => { if (restOver) dismissRest() }

  // AND IT CLEARS ITSELF. "Rest done" is a prompt, not a state: a fixed bar on every tab that the chat composer rides
  // above. Ashley, 8 Sep 2026: it "does not clear after a rest period" and "clips the chat box"; 22 Dec 2026: "until I
  // dismiss it". Old news goes on the tick that drives the countdown (a phone back from a pocket)...
  useEffect(() => {
    if (!restEndsAt || !identity.profileId) return
    void restRemainingMs
    if (!isRestOverrunExpired(restEndsAt, getAppNow(identity.profileId).getTime())) return
    dismissRest()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restEndsAt, restRemainingMs, identity.profileId])

  // ...and otherwise after its ten seconds on a screen that is being looked at, measured on the clock that elapses, or
  // at once when he goes into a set's box: he is on the set, so it has nothing left to say. Never mid-tap: while a
  // finger is down, or has just been, it waits for the hand to go.
  useEffect(() => {
    if (!restOver || !restEndsAt) return
    let seen = 0
    let since: number | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let down = false
    let touchedAt = -Infinity
    const looked = () => seen + (since == null ? 0 : performance.now() - since)
    const leave = () => {
      if (down || performance.now() - touchedAt < 500) { timer = setTimeout(leave, 250); return }
      if (isRestOverrunExpired(restEndsAt, getAppNow(identity.profileId ?? undefined).getTime(), looked())) dismissRest()
    }
    const look = () => {
      clearTimeout(timer)
      if (document.visibilityState === 'visible') {
        since ??= performance.now()
        timer = setTimeout(leave, Math.max(0, REST_DONE_SEEN_MS - looked()) + 30)
      } else if (since != null) { seen = looked(); since = null; down = false }
    }
    const press = () => { down = true; touchedAt = performance.now() }
    const lift = () => { down = false; touchedAt = performance.now() }
    // A page still gliding counts as a hand on it.
    const glide = () => { touchedAt = performance.now() }
    const box = (e: FocusEvent) => { if (e.target instanceof Element && e.target.closest('[data-set-box]')) dismissRest() }
    look()
    document.addEventListener('visibilitychange', look)
    document.addEventListener('focusin', box)
    window.addEventListener('pointerdown', press, true)
    window.addEventListener('scroll', glide, { capture: true, passive: true })
    for (const up of ['pointerup', 'pointercancel']) window.addEventListener(up, lift, true)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', look)
      document.removeEventListener('focusin', box)
      window.removeEventListener('pointerdown', press, true)
      window.removeEventListener('scroll', glide, true)
      for (const up of ['pointerup', 'pointercancel']) window.removeEventListener(up, lift, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restOver, restEndsAt, identity.profileId])

  // --- Cross-tree set-focus request (BottomDock -> the matching ExerciseRow,
  // different subtrees) — transient, never persisted.
  const [requestedSetFocus, setRequestedSetFocus] = useState<SetFocusRequest | null>(null)
  const requestSetFocus = useCallback((request: SetFocusRequest) => setRequestedSetFocus(request), [])
  const clearSetFocusRequest = useCallback(() => setRequestedSetFocus(null), [])

  const value: ActiveSessionValue = {
    ...identity,
    ready,
    loadState,
    setsKnown,
    logs,
    setsFor,
    refresh,
    logSet,
    logOwnSet,
    deleteSet: takeOffSet,
    retrySet: retryFailedSet,
    status,
    startedAtIso,
    startSession: () => startSession(),
    startSessionAt: (atIso: string) => startSession(atIso),
    finishSession,
    startRest,
    adjustRest,
    dismissRest,
    beginPractice,
    endPractice,
    restEndsAt,
    restLabel,
    restRemainingMs,
    restTargetSetNumber,
    restTotalMs,
    restNext,
    requestedSetFocus,
    requestSetFocus,
    clearSetFocusRequest,
    ghosts,
    loadGhosts,
    declaredOffPlan,
    setDraft,
    saveSetDraft,
    clearSetDrafts,
    tightAreas,
    setTightAreas,
    extraSetsFor,
    setExtraSets,
    declareOffPlan,
    undeclareOffPlan,
  }

  return <ActiveSessionContext.Provider value={value}>{children}</ActiveSessionContext.Provider>
}
