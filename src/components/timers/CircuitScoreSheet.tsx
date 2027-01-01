import { useEffect, useMemo, useState } from 'react'
import { Minus, Plus, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { useActiveSession } from '@/hooks/useActiveSession'
import { useTimers } from '@/hooks/useTimers'
import { EFFORTS, type EffortKey } from '@/lib/cardio-effort'
import type { RoundConfig, RoundLogSummary } from '@/lib/timer-engine'
import {
  circuitFormatOf, sameWorkoutKey, scoreFromTimer, lastScoreFor, circuitScores, compareLine, scoreIsValid, scoreOnDay, scoreLine, circuitLength, runOf,
  stationEntriesFor, syncCircuitScores, countsInMoves, roundsScoreAt, STATION_UNIT_WORD, type CircuitScore, type StationEntry,
} from '@/lib/circuit-score'
import { RunSummary } from '@/components/exercise/CardioSetRow'
import { saveCircuitScore } from '@/components/timers/circuit-score-save'
import { deleteCircuitScore } from '@/lib/circuit-day'
import { getSetsForDates } from '@/lib/set-log-store'
import { getExerciseId } from '@/lib/exercise-db'
import { CIRCUIT_SCORE_WORDS as W } from '@/lib/circuit-score-words'

// ---------------------------------------------------------------------------
// THE SCORE AT THE END OF A DESIGNED CIRCUIT (his request 19 Dec 2026; circuit-score.ts). Opens where the timer's Log
// session used to ask "What was this block?" for a designed workout. ONE TAP saves: the score is pre-filled from the
// timer (the AMRAP's tally, the For Time's clock, the rounds done), last time's score for the same workout sits beside
// it with no judgement word, and each station can be written down in its own unit underneath, never required.
// Saving: the score (phone first, then the table), the circuit sets for kg × reps stations (marked, so progression
// skips them), and the workout's own cardio row under its name so the day reads done. The round is released only
// after that lands, as every Log session's is. OPENED AGAIN ON A SAVED SCORE it changes that one, or deletes it
// (22 Dec 2026): a saved score could be neither fixed nor taken off.
// ---------------------------------------------------------------------------

export function CircuitScoreSheet({ open, onOpenChange, profileId, config, summary, liveWeek, onSaved, onRemoved, prescribedRpe, title, releaseTimer = true }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  profileId: string
  config: RoundConfig
  summary: RoundLogSummary | null
  liveWeek: number | null
  onSaved: (line: string) => void
  /** Offered only where a saved score is opened to be changed: he may delete it there too. */
  onRemoved?: (line: string) => void
  /** The plan's own effort, for a finisher of the plan's (RPE 7 for one designed in the chat). */
  prescribedRpe?: number
  /** What to call it, when the name it is logged under is the plan's whole line. */
  title?: string
  /** Logged without the timer (the workout screen's own road): whatever timer is running is not his circuit, so it stays. */
  releaseTimer?: boolean
}) {
  const timers = useTimers()
  const session = useActiveSession()
  const name = config.planned?.activity ?? 'Circuit'
  const said = title ?? name
  const date = config.planned?.date ?? session.date
  const format = circuitFormatOf(config)
  const key = sameWorkoutKey(format, config.stations ?? [])
  const length = circuitLength(format, runOf(config, null, 0))
  // LAST TIME FROM ANY PHONE: the table is read once when the sheet opens, and the line follows when it lands.
  const [synced, setSynced] = useState(0)
  useEffect(() => { let live = true; void syncCircuitScores(profileId).then(() => { if (live) setSynced(n => n + 1) }); return () => { live = false } }, [profileId])
  // THE SCORE ALREADY SAVED FOR IT THAT DAY: a workout has one, so this changes it, and the sheet opens on it.
  const existing = useMemo(() => scoreOnDay(circuitScores(profileId), name, date, key), [profileId, name, date, key, open, synced])
  const last = useMemo(() => lastScoreFor(circuitScores(profileId), key, date, length, existing?.id), [profileId, key, date, length, existing, open, synced])
  const [score, setScore] = useState<CircuitScore>(() => (summary ? null : existing?.score) ?? scoreFromTimer(config, summary))
  const [entries, setEntries] = useState<StationEntry[]>(() => (existing?.stations.length ? existing.stations : stationEntriesFor(config)))
  const [stationsOpen, setStationsOpen] = useState(() => !!existing?.stations.length)
  const [effort, setEffort] = useState<EffortKey | null>(existing?.run?.effort ?? null)
  const [failed, setFailed] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState(false)
  // A PAST DAY'S SET NUMBERS, READ BEFORE ANY OF HIS WEIGHTS IS NUMBERED (22 Dec 2026): today's come from the session;
  // a past day's were taken as "none", and a circuit's curls were written over the curls he had really done.
  const [pastTaken, setPastTaken] = useState<Map<string, number[]> | null>(null)
  useEffect(() => {
    if (date === session.date) return
    let live = true
    void getSetsForDates(profileId, [date], { throwOnFail: true }).then(m => {
      if (!live) return
      const by = new Map<string, number[]>()
      for (const l of m.get(date) ?? []) { const id = l.exercise_id ?? getExerciseId(l.exercise_name); by.set(id, [...(by.get(id) ?? []), l.set_number]) }
      setPastTaken(by)
    }).catch(() => { /* stays unread: a weight is then refused, never guessed over */ })
    return () => { live = false }
  }, [profileId, date, session.date])

  const valid = scoreIsValid(score)
  // Its heart rate and calories, when the timer ran it (never for a score changed or written down by hand).
  const run = summary && releaseTimer ? timers.timedRun : null
  const save = async () => {
    if (!valid || busy) return
    setBusy(true)
    // THE STATIONS ONLY WHEN HE OPENED THEM: a pre-filled number he never saw is the design's, not what he did.
    const saved = await saveCircuitScore({
      profileId, date, name, config, score, entries: stationsOpen ? entries : [], effort, timerMinutes: summary?.durationMinutes ?? null, run, prescribedRpe, liveWeek,
      taken: date === session.date ? id => session.logs.filter(l => (l.exercise_id ?? getExerciseId(l.exercise_name)) === id).map(l => l.set_number)
        : pastTaken ? id => pastTaken.get(id) ?? [] : null,
      // NEVER THE GYM SESSION'S OWN SAVE: that opened a session nobody started, on every tab, with no way to finish it.
      logOwnSet: session.logOwnSet, nowIso: new Date().toISOString(),
    })
    setBusy(false)
    if (typeof saved === 'string') { setFailed(saved === 'day_unread' ? W.dayUnread : W.failed); return }
    session.refresh()
    if (releaseTimer) timers.reset()
    onSaved(`${saved.before ? W.changed : W.saved} · ${said} · ${saved.line}`)
  }
  const remove = async () => {
    if (!existing || busy) return
    setBusy(true)
    const gone = await deleteCircuitScore(profileId, existing)
    setBusy(false)
    if (!gone) { setFailed(W.removeFailed); setRemoving(false); return }
    session.refresh()
    onRemoved?.(W.removed(said))
  }

  const stepper = (label: string, value: number, onChange: (n: number) => void, testid: string, min = 0, max = 200) => (
    <div className="flex items-center justify-between gap-3" data-testid={testid}>
      <span className="text-[0.875rem]">{label}</span>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`${label}: one less`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}
          className="flex size-11 items-center justify-center rounded-full border border-[color:var(--hairline)] disabled:opacity-40"><Minus className="size-4" aria-hidden /></button>
        <span className="tabular-mono w-10 text-center text-[1.25rem] font-semibold" data-testid={`${testid}-value`}>{value}</span>
        <button type="button" aria-label={`${label}: one more`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}
          className="flex size-11 items-center justify-center rounded-full border border-[color:var(--hairline)] disabled:opacity-40"><Plus className="size-4" aria-hidden /></button>
      </div>
    </div>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* THE TOPMOST THING ON SCREEN (22 Dec 2026): opened from the workout screen (z-80) it was drawn behind it, and
          every tap fell through to a sheet nobody could see. */}
      <DialogContent data-testid="circuit-score-sheet" className="z-[91]" overlayClassName="z-[90]">
        <DialogHeader>
          <DialogTitle className="pr-8">{`${said} · ${W.yourScore}`}</DialogTitle>
          <DialogDescription>{W.ask(format)}</DialogDescription>
        </DialogHeader>

        <div className="flex min-w-0 flex-col gap-3">
          {score.kind === 'amrap' && (<>
            {stepper(W.rounds, score.rounds, n => setScore({ ...score, rounds: n }), 'score-rounds')}
            {stepper(W.extraReps, score.reps, n => setScore({ ...score, reps: n }), 'score-reps', 0, 500)}
          </>)}
          {existing && summary && <p className="text-[0.8125rem] text-muted-foreground" data-testid="score-replaces">{W.replaces(scoreLine(existing.score))}</p>}
          {/* A FOR TIME IS ONE OR THE OTHER, his to say: the timer picks it when it ran, and by hand it starts blank. */}
          {score.kind === 'fortime' && (
            <div className="flex gap-2" role="radiogroup" aria-label={W.ask(format)}>
              {([[false, W.finishedIn], [true, W.hitCap]] as const).map(([cap, label]) => {
                const on = !!score.capped === cap
                return (
                  <button key={label} type="button" role="radio" aria-checked={on} data-testid={cap ? 'score-hit-cap' : 'score-finished-in'}
                    onClick={() => { if (!on) setScore(cap ? { kind: 'fortime', capped: true, capSeconds: config.workSeconds, rounds: summary?.scored?.tally ?? 0 } : { kind: 'fortime', seconds: 0 }) }}
                    className="min-h-11 flex-1 rounded-full border text-[0.8125rem]"
                    style={{ borderColor: on ? 'var(--primary)' : 'var(--hairline)', color: on ? 'var(--primary-text)' : undefined }}>
                    {label}
                  </button>
                )
              })}
            </div>
          )}
          {score.kind === 'fortime' && !score.capped && (
            <div className="flex items-center justify-between gap-3" data-testid="score-time">
              <span className="text-[0.875rem]">{W.time}</span>
              <div className="flex items-center gap-1.5">
                <input aria-label={W.minutes} inputMode="numeric" className="h-11 w-14 rounded-lg border border-[color:var(--hairline)] bg-transparent text-center tabular-mono text-[1.125rem]"
                  value={Math.floor(score.seconds / 60)} onChange={e => { const m = Math.max(0, Math.min(240, Number(e.target.value.replace(/\D/g, '')) || 0)); setScore({ kind: 'fortime', seconds: m * 60 + (score.seconds % 60) }) }} />
                <span>:</span>
                <input aria-label={W.seconds} inputMode="numeric" className="h-11 w-14 rounded-lg border border-[color:var(--hairline)] bg-transparent text-center tabular-mono text-[1.125rem]"
                  value={String(score.seconds % 60).padStart(2, '0')} onChange={e => { const sec = Math.max(0, Math.min(59, Number(e.target.value.replace(/\D/g, '')) || 0)); setScore({ kind: 'fortime', seconds: Math.floor(score.seconds / 60) * 60 + sec }) }} />
              </div>
            </div>
          )}
          {score.kind === 'fortime' && score.capped && (<>
            <p className="text-[0.8125rem] text-muted-foreground" data-testid="score-capped">{W.capped(score.capSeconds)}</p>
            {stepper(W.roundsFinished, score.rounds, n => setScore({ ...score, rounds: n }), 'score-rounds', 0, 50)}
          </>)}
          {/* WHAT HE DID, EVEN UNDER ONE WHOLE ROUND (22 Dec 2026: three moves of five could only be saved as a round he had
              not done). A class runs its first moves over before the next, so it is counted in moves alone. */}
          {score.kind === 'rounds' && (countsInMoves(config)
            ? stepper(W.movesDone, score.moves?.done ?? score.rounds * (config.stations?.length ?? 1), n => setScore(roundsScoreAt(config, n)), 'score-moves', 0, config.rounds)
            : <>
              {stepper(score.minutes ? W.minutesDone : W.roundsDone, score.rounds, n => setScore({ ...score, rounds: n, ...(n === score.of ? { moves: undefined } : {}) }), 'score-rounds', 0, score.of ?? 200)}
              {format === 'rounds' && (config.stations?.length ?? 0) > 1 && score.of != null && score.rounds < score.of
                && stepper(W.movesInto, score.moves?.done ?? 0, n => setScore({ ...score, moves: n > 0 ? { done: n, of: config.stations!.length } : undefined }), 'score-moves', 0, config.stations!.length - 1)}
            </>)}

          {/* TODAY BESIDE LAST TIME, never a judgement; a first time names only today. */}
          {valid && (
            <p data-testid="score-compare" className="rounded-xl px-3 py-2.5 text-[0.9375rem] font-medium" style={{ background: 'var(--surface-raised)' }}>
              {compareLine(last, score, length)}
            </p>
          )}

          <div>
            <p className="mb-1.5 text-[0.75rem] text-muted-foreground">{W.howHard}</p>
            <div className="flex gap-2" role="group" aria-label={W.howHard}>
              {EFFORTS.map(e => (
                <button key={e.key} type="button" aria-pressed={effort === e.key} data-testid={`score-effort-${e.key}`}
                  onClick={() => setEffort(effort === e.key ? null : e.key)}
                  className="min-h-11 flex-1 rounded-full border text-[0.8125rem]"
                  style={{ borderColor: effort === e.key ? 'var(--primary)' : 'var(--hairline)', color: effort === e.key ? 'var(--primary-text)' : undefined }}>
                  {e.label}
                </button>
              ))}
            </div>
          </div>

          {/* EACH STATION, OPTIONAL, AFTER THE SCORE: pre-filled from the design, in its own unit, never required. */}
          {entries.length > 0 && (
            <div>
              <button type="button" data-testid="score-stations-toggle" aria-expanded={stationsOpen} onClick={() => setStationsOpen(o => !o)}
                className="flex min-h-11 w-full items-center justify-between text-[0.8125rem] text-[color:var(--primary-text)]">
                {W.stationsToggle}
                <ChevronDown className={`size-4 transition-transform ${stationsOpen ? 'rotate-180' : ''}`} aria-hidden />
              </button>
              {stationsOpen && (
                <div className="mt-1 flex flex-col gap-2" data-testid="score-stations">
                  <p className="text-[0.75rem] text-muted-foreground">{W.stationsHint}</p>
                  {entries.map((e, k) => (
                    <div key={`${e.name}-${k}`} className="flex items-center justify-between gap-2" data-testid="score-station">
                      <span className="min-w-0 flex-1 break-words text-[0.8125rem] leading-tight">{e.name}</span>
                      {e.unit === 'kg_reps' && (<>
                        <input aria-label={`${e.name} kg`} inputMode="decimal" data-testid="score-station-kg"
                          className="h-11 w-16 rounded-lg border border-[color:var(--hairline)] bg-transparent text-center tabular-mono"
                          value={e.kg ?? ''} onChange={ev => { const v = ev.target.value.replace(/[^\d.]/g, ''); setEntries(es => es.map((x, j) => j === k ? { ...x, kg: v === '' ? null : Number(v) } : x)) }} />
                        <span className="text-[0.75rem] text-muted-foreground">{STATION_UNIT_WORD.kg_reps}</span>
                      </>)}
                      <input aria-label={`${e.name} ${STATION_UNIT_WORD[e.unit === 'kg_reps' ? 'reps' : e.unit]}`} inputMode="numeric" data-testid="score-station-value"
                        className="h-11 w-16 rounded-lg border border-[color:var(--hairline)] bg-transparent text-center tabular-mono"
                        value={e.value ?? ''} onChange={ev => { const v = ev.target.value.replace(/\D/g, ''); setEntries(es => es.map((x, j) => j === k ? { ...x, value: v === '' ? null : Number(v) } : x)) }} />
                      <span className="w-8 text-[0.75rem] text-muted-foreground">{e.unit === 'kg_reps' ? 'reps' : STATION_UNIT_WORD[e.unit]}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {failed && <p role="alert" className="text-[0.8125rem] text-[color:var(--role-warn-text)]">{failed}</p>}
          <Button data-testid="score-save" disabled={!valid || busy} onClick={() => void save()} className="min-h-12">{existing ? W.saveChange : W.save}</Button>
          <RunSummary run={run} activity={name} minutes={summary?.durationMinutes ?? 0} rounds />
          {existing && onRemoved && (removing ? (
            <div className="space-y-2" data-testid="score-remove-ask">
              <p className="text-[0.8125rem]">{W.removeAsk}</p>
              <div className="flex gap-2">
                <Button variant="destructive" className="min-h-11 flex-1" disabled={busy} data-testid="score-remove-yes" onClick={() => void remove()}>{W.removeYes}</Button>
                <Button variant="outline" className="min-h-11 flex-1" disabled={busy} onClick={() => setRemoving(false)}>{W.removeNo}</Button>
              </div>
            </div>
          ) : (
            <button type="button" className="min-h-11 text-[0.8125rem] text-muted-foreground" data-testid="score-remove" onClick={() => setRemoving(true)}>{W.remove}</button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
