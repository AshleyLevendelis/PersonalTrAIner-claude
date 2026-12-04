// ---------------------------------------------------------------------------
// SETS FROM THE WATCH, WAITING (27 Nov 2026, the gym-floor review): a set logged on the watch is saved by the Exercise
// list's own tick, so it waits on the phone until Exercise is open. Back from the gym he opens the app on Home and the
// sets sat there unsaid. Home now says so, with one tap to the list that saves them. Phone app only; draws nothing
// with nothing waiting. Its own download, like the watch's part of Exercise.
// ---------------------------------------------------------------------------
import { useEffect, useState } from 'react'
import { Watch } from 'lucide-react'
import { waitingWatchSets, subscribeWatchSets, pendingWatchFinish } from '@/lib/watch-session'
import { tabHash } from '@/lib/app-route'

/** "3 sets from your watch are waiting", or null with none for today (an undo is not a set). */
function waitingLine(count: number): string | null {
  if (count <= 0) return null
  return count === 1 ? '1 set from your watch is waiting' : `${count} sets from your watch are waiting`
}

export default function WatchSetsWaiting({ today }: { today: string }) {
  const read = () => waitingWatchSets().filter(s => s.date === today && !s.undo && !s.effort).length
  // ENDED ON THE WATCH (his live session 4 Dec 2026): Exercise finishes it with its own Finish, so Home says so.
  const ended = () => pendingWatchFinish()?.date === today
  const [count, setCount] = useState(read)
  const [watchEnded, setWatchEnded] = useState(ended)
  useEffect(() => { setCount(read()); setWatchEnded(ended()); return subscribeWatchSets(() => { setCount(read()); setWatchEnded(ended()) }) }, [today]) // eslint-disable-line react-hooks/exhaustive-deps
  const line = watchEnded ? `Your watch ended your workout${count > 0 ? ` · ${count} ${count === 1 ? 'set' : 'sets'} to save` : ''}` : waitingLine(count)
  if (!line) return null
  return (
    <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 py-2 bg-[color:var(--surface-raised)]" data-testid="watch-sets-home" role="status">
      <span className="flex min-w-0 items-center gap-2 text-[0.8125rem]">
        <Watch className="size-4 shrink-0 text-primary-text" aria-hidden />
        <span className="min-w-0">{line}</span>
      </span>
      <button type="button" className="hit-slop-44 shrink-0 min-h-11 px-2 text-xs font-semibold text-primary-text" onClick={() => { location.hash = tabHash('exercise') }}>
        {watchEnded ? 'Finish it' : 'Save them'}
      </button>
    </div>
  )
}
