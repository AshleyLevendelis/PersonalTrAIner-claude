// ---------------------------------------------------------------------------
// "3 sets from your watch saved to Monday · Undo", WHEREVER HE IS (23 Dec 2026; the saving is watch-late.ts). Runs on open,
// when the watch sends more, when the app comes back to the front and when the signal does. What could not be saved is said
// here too, with why, until he dismisses it: a set is never let go unsaid. Phone app only, its own download.
// ---------------------------------------------------------------------------
import { useCallback, useEffect, useRef, useState } from 'react'
import { useActiveSession } from '@/hooks/useActiveSession'
import { lateDayWords, lateSavedLine, saveLateWatchSets, undoLateDay, type LateContext, type LateDay, type LateLeft } from '@/lib/watch-late'
import { dropWatchSets, subscribeWatchSets, waitingWatchSets } from '@/lib/watch-session'
import { noteWatchSaved } from '@/lib/watch-sync'

export default function WatchLate({ onSaved, ready, ...ctx }: Omit<LateContext, 'today'> & {
  /** The plan is the server's own: a lift is looked for in the week as it stands. */
  ready: boolean
  /** The week, Home and the coach read again. */ onSaved: () => void }) {
  const { date: today } = useActiveSession()
  const now = useRef({ ctx: { ...ctx, today }, onSaved })
  now.current = { ctx: { ...ctx, today }, onSaved }
  const [days, setDays] = useState<LateDay[]>([])
  const [left, setLeft] = useState<LateLeft[]>([])
  const [waiting, setWaiting] = useState(0)
  const [failed, setFailed] = useState<string | null>(null)

  const run = useCallback(async () => {
    const { today } = now.current.ctx
    if (!today) return
    if (!ready) { setWaiting(navigator.onLine ? 0 : waitingWatchSets().filter(s => s.date < today && !s.undo && !s.effort).length); return }
    const r = await saveLateWatchSets(now.current.ctx)
    setLeft(r.left)
    setWaiting(r.waiting)
    if (!r.days.length) return
    // More of the same day (he is still lifting past midnight): one line, counting up, its Undo taking back all of it.
    setDays(was => r.days.reduce((all, d) => {
      const had = all.find(x => x.date === d.date)
      return had ? all.map(x => (x === had ? { ...had, count: had.count + d.count, keys: [...had.keys, ...d.keys], own: [...had.own, ...d.own] } : x)) : [...all, d]
    }, was))
    now.current.onSaved()
  }, [ready])
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    // A moment's wait: the watch sends a session's sets one after another.
    const soon = () => { clearTimeout(t); t = setTimeout(() => void run(), 600) }
    const seen = () => { if (document.visibilityState === 'visible') soon() }
    soon()
    const off = subscribeWatchSets(soon)
    window.addEventListener('online', soon)
    document.addEventListener('visibilitychange', seen)
    return () => { clearTimeout(t); off(); window.removeEventListener('online', soon); document.removeEventListener('visibilitychange', seen) }
  }, [run, today])

  const undo = async (d: LateDay) => {
    setDays(all => all.filter(x => x.date !== d.date))
    if (!(await undoLateDay(now.current.ctx, d))) setFailed(`Couldn't take all of that back. Check ${lateDayWords(d.date, today)} in your session history.`)
    now.current.onSaved()
  }
  const dismiss = (l: LateLeft) => { noteWatchSaved(l.date, l.ids); dropWatchSets(l.ids); setLeft(all => all.filter(x => x.key !== l.key)) }

  const lines: { key: string; say: string; tap?: [string, () => void][] }[] = [
    ...days.map(d => ({ key: d.date, say: lateSavedLine(d, today), tap: [['Undo', () => void undo(d)], ['OK', () => setDays(all => all.filter(x => x !== d))]] as [string, () => void][] })),
    ...left.map(l => ({ key: l.key, say: l.say, tap: [['Dismiss', () => dismiss(l)]] as [string, () => void][] })),
    ...(failed ? [{ key: 'failed', say: failed, tap: [['OK', () => setFailed(null)]] as [string, () => void][] }] : []),
    ...(waiting ? [{ key: 'waiting', say: waiting === 1 ? '1 set from your watch is waiting' : `${waiting} sets from your watch are waiting` }] : []),
  ]
  if (!lines.length) return null
  return (
    <div role="status" data-testid="watch-late" className="fixed left-3 right-3 z-40 max-h-[50vh] overflow-y-auto rounded-2xl border border-border bg-popover text-popover-foreground shadow-lg"
      style={{ top: 'calc(3.25rem + env(safe-area-inset-top))' }}>
      {lines.map(({ key, say, tap }) => (
        <div key={key} className="flex min-h-11 flex-wrap items-center justify-end gap-x-2 px-3 py-1 text-[0.8125rem]" data-late={key}>
          <span className="min-w-[60%] flex-1">{say}</span>
          {tap?.map(([word, go]) => <button key={word} type="button" className="min-h-11 shrink-0 px-2 text-xs font-semibold text-primary-text" onClick={go}>{word}</button>)}
        </div>
      ))}
    </div>
  )
}
