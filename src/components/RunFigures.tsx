import { useEffect, useState } from 'react'
import { useActiveSession } from '@/hooks/useActiveSession'
import { useZoneBasis } from '@/hooks/useZoneBasis'
import { FiguresNotes, WorkoutFigures } from '@/components/WorkoutFigures'
import { activityAccessAsked, askActivityAccess } from '@/lib/activity-recording'
import { tracksSteps } from '@/lib/cardio-kinds'
import { wristIsIndicative } from '@/lib/heart-zones'
import { zonesBarred } from '@/lib/health-conditions'
import { pairedStrap } from '@/lib/strap-live'
import { END_PATH_LIMIT_MS } from '@/lib/time-limit'
import { doneWithRun, readRun, runReadNow, runnerNow, useLoggedRun, type RunRead, type TimedRun } from '@/lib/timed-run'

// ---------------------------------------------------------------------------
// A ROUND'S SUMMARY, THE WALK'S OWN (his words 1 Jan 2027, timed-run.ts): the same tiles, heart rate graph and time in the
// five zones, from the same readers, the same zone scale and the same rule about who is never shown a zone. Drawn UNDER
// the log's own question, never over it, so a slow phone cannot hold the log up or move the button he is about to tap.
// With nothing read there is no chart and no zero: the walk's own line says what is still to come.
// ---------------------------------------------------------------------------
export default function RunFigures({ run, activity, minutes, rounds, logged }: {
  run: TimedRun; activity: string; minutes: number
  /** Already logged: the summary in its own card, kept until Done. */
  logged?: 'tools' | 'row'
  /** It was rounds: a wrist reading is a guide (heart-zones.ts, which knows skipping too). */
  rounds: boolean
}) {
  const { profileId, date } = useActiveSession()
  const [read, setRead] = useState<RunRead | null>(() => runReadNow(run))
  const [waited, setWaited] = useState<'no' | 'slow' | 'answered'>('no')
  const [asked, setAsked] = useState(activityAccessAsked)
  useEffect(() => {
    let live = true
    setRead(runReadNow(run))
    setWaited('no')
    void readRun(run, activity, profileId).then(r => { if (live) { setRead(r); setWaited('answered') } })
    // A phone that does not answer is not waited for; its answer is still shown if it comes.
    const t = setTimeout(() => setWaited(w => (w === 'no' ? 'slow' : w)), END_PATH_LIMIT_MS)
    return () => { live = false; clearTimeout(t) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.startedAt, run.endedAt, activity, profileId])
  // THE WALK'S OWN ZONES: the one scale, off for a health condition, pregnancy, no age, or a profile that is not known.
  const him = runnerNow(profileId)
  const scale = useZoneBasis(profileId, date, !zonesBarred(him?.health_conditions), him)

  const note = 'text-[0.71875rem] text-muted-foreground'
  if (waited === 'slow' && !read) return <p className={note} data-run-slow>Your phone hasn’t answered yet. Heart rate and calories fill in on their own when it does.</p>
  if (!read && waited === 'answered') return null
  if (!read || scale === undefined) return <p className={note} data-run-reading>Reading your phone…</p>
  const f = read.figures
  const some = f.avgHeartRate != null || f.kcal != null
  // Under the log's own row with nothing read: the row says what it has, and Home fills the rest in.
  if (!some && logged === 'row') return null
  if (!some && !asked && f.phoneRead) {
    return (
      <button type="button" className="min-h-11 text-left text-[0.8125rem] font-semibold text-primary-text" data-run-allow
        onClick={() => void askActivityAccess().then(() => readRun(run, activity, profileId, true)).then(r => { setAsked(true); if (r) setRead(r) })}>
        Show heart rate and calories for this
      </button>
    )
  }
  const body = (
    <div className="space-y-3.5" data-run-figures={some ? 'some' : 'none'}>
      {some && (
        <WorkoutFigures
          minutes={minutes} km={f.distanceKm} showPace={tracksSteps(activity)} kcal={f.kcal} kcalEstimated={f.kcalEstimated} steps={f.steps}
          avgHeart={f.avgHeartRate} maxHeart={f.maxHeartRate} samples={read.samples}
          start={new Date(run.startedAt)} end={new Date(run.endedAt)} zoneScale={scale} pauses={run.pauses}
        />
      )}
      {f.avgHeartRate != null && wristIsIndicative(activity, rounds) && !(f.heartFromStrap && pairedStrap()) && (
        <p className={note} data-run-indicative>Heart rate is indicative on the wrist during rounds: it lags the effort.</p>
      )}
      <FiguresNotes figures={f} onFoot={tracksSteps(activity)} />
    </div>
  )
  if (!logged || !some) return body
  return (
    <div className="mt-2 space-y-2 rounded-[20px] p-4" style={{ background: 'var(--surface-raised)', border: '1px solid rgba(var(--glow-rgb), .35)' }} data-run-logged>
      {body}
      <div className="-my-2 flex justify-end">
        <button type="button" className="min-h-11 px-1 text-[0.8125rem] font-semibold text-primary-text" onClick={doneWithRun} data-run-done>Done</button>
      </div>
    </div>
  )
}

/** The run he has just logged, kept until Done, as a walk's summary is. `of`: only under that log's own row. */
export function LoggedRunFigures({ of }: { of?: { id?: string; clientId?: string } }) {
  const l = useLoggedRun()
  if (!l || (of && !((!!of.clientId && of.clientId === l.log.clientId) || (!!of.id && of.id === l.log.id)))) return null
  return <RunFigures run={l.run} activity={l.activity} minutes={l.minutes} rounds={l.rounds} logged={of ? 'row' : 'tools'} />
}
