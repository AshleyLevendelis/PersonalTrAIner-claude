// ---------------------------------------------------------------------------
// "3 sets from your watch saved to Monday · Undo", WHEREVER HE IS (23 Dec 2026; the saving is watch-late.ts). Runs on open,
// when the watch sends more, when the app comes back to the front and when the signal does. What could not be saved is said
// here too, with why, until he dismisses it: a set is never let go unsaid. Phone app only, its own download.
//
// IN THE PAGE, NEVER OVER IT (the third round): at the top of the page, above what the tab shows; the chat and the shopping
// list fill the screen with a page of their own, so there it is the last row of their top bar. What was saved leaves by itself
// with its Undo, ten minutes on, as the app's other Undos do.
// ---------------------------------------------------------------------------
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useActiveSession } from '@/hooks/useActiveSession'
import { lateDayWords, lateSavedLine, saveAnyway, saveLateWatchSets, undoLateDay, type LateContext, type LateDay, type LateLeft } from '@/lib/watch-late'
import { dropWatchSets, subscribeWatchSets, waitingWatchSets } from '@/lib/watch-session'
import { noteWatchSaved } from '@/lib/watch-saved'
import { SCREEN_UNDO_WINDOW_MS } from '@/lib/screen-edit-undo'

type Said = LateDay & { until: number }

export default function WatchLate({ onSaved, ready, bar, ...ctx }: Omit<LateContext, 'today'> & {
  /** The full page showing now, by its top bar's test id; null on an ordinary page. */
  bar: 'chat-header' | 'grocery-topbar' | null
  /** The plan is the server's own: a lift is looked for in the week as it stands. */
  ready: boolean
  /** The week, Home and the coach read again. */ onSaved: () => void }) {
  const { date: today } = useActiveSession()
  const now = useRef({ ctx: { ...ctx, today }, onSaved })
  now.current = { ctx: { ...ctx, today }, onSaved }
  const [days, setDays] = useState<Said[]>([])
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
    const until = Date.now() + SCREEN_UNDO_WINDOW_MS
    setDays(was => r.days.reduce((all, d) => {
      const had = all.find(x => x.date === d.date)
      return had ? all.map(x => (x === had ? { ...had, until, count: had.count + d.count, warm: had.warm + d.warm, keys: [...had.keys, ...d.keys], own: [...had.own, ...d.own], felt: [...d.felt, ...had.felt] } : x)) : [...all, { ...d, until }]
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

  useEffect(() => {
    if (!days.length) return
    const go = () => { const now = Date.now(); setDays(all => (all.some(d => d.until <= now) ? all.filter(d => d.until > now) : all)) }
    const t = setTimeout(go, Math.max(0, Math.min(...days.map(d => d.until)) - Date.now()) + 50)
    document.addEventListener('visibilitychange', go)
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', go) }
  }, [days])

  const undo = async (d: LateDay) => {
    setDays(all => all.filter(x => x.date !== d.date))
    if (!(await undoLateDay(now.current.ctx, d))) setFailed(`Couldn't take all of that back. Check ${lateDayWords(d.date, today)} in your session history.`)
    now.current.onSaved()
  }
  const dismiss = (l: LateLeft) => { noteWatchSaved(l.date, l.ids); dropWatchSets(l.ids); setLeft(all => all.filter(x => x.key !== l.key)) }

  const lines: { key: string; say: string; tap?: [string, () => void][] }[] = [
    ...days.map(d => ({ key: d.date, say: lateSavedLine(d, today), tap: [['Undo', () => void undo(d)], ['OK', () => setDays(all => all.filter(x => x !== d))]] as [string, () => void][] })),
    ...left.map(l => ({ key: l.key, say: l.say, tap: [...(l.ask ? [['Save it', () => { saveAnyway(l.ids); void run() }]] : []), ['Dismiss', () => dismiss(l)]] as [string, () => void][] })),
    ...(failed ? [{ key: 'failed', say: failed, tap: [['OK', () => setFailed(null)]] as [string, () => void][] }] : []),
    ...(waiting ? [{ key: 'waiting', say: waiting === 1 ? '1 set from your watch is waiting' : `${waiting} sets from your watch are waiting` }] : []),
  ]
  // The full page's own top bar, which can arrive a moment after the tab does.
  const [at, setAt] = useState<Element | null>(null)
  const any = lines.length > 0
  useEffect(() => {
    setAt(null)
    if (!bar || !any) return
    const look = () => { const e = document.querySelector(`[data-testid="${bar}"]`); if (e) { setAt(e); clearInterval(t) } }
    const t = setInterval(look, 200)
    look()
    return () => clearInterval(t)
  }, [bar, any])
  if (!any || (bar && !at)) return null
  const box = (
    <div role="status" data-testid="watch-late" className={bar ? 'max-h-[40dvh] overflow-y-auto border-t border-[color:var(--hairline)]' : 'rounded-2xl border border-border bg-popover text-popover-foreground'}>
      {lines.map(({ key, say, tap }) => (
        <div key={key} className="flex min-h-11 flex-wrap items-center justify-end gap-x-2 px-3 py-1 text-[0.8125rem]" data-late={key}>
          <span className="min-w-[60%] flex-1">{say}</span>
          {tap?.map(([word, go]) => <button key={word} type="button" className="min-h-11 shrink-0 px-2 text-xs font-semibold text-primary-text" onClick={go}>{word}</button>)}
        </div>
      ))}
    </div>
  )
  return bar && at ? createPortal(box, at) : box
}
