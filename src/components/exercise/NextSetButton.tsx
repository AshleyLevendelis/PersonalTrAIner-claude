import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { readNextSet, nextSetTick, nextSetLabel, nextSetParts, needsWeight, needsReps, type NextSet } from '@/lib/next-set-label'

/**
 * The fixed button during a session: "Log set 3 · Bench 80 kg × 6".
 *
 * It WATCHES the list rather than working the set out, because SetGrid is
 * the one place that knows which set is next and what a blank box saves —
 * and the label must change the moment a box is typed in or a tick lands.
 * One tap presses that same tick, so the button can only ever do what the
 * tick does. With no weight to take it opens the box instead: pressing a
 * tick that would refuse would look like a dead button.
 */
/**
 * A THUMB BOUNCE IS ONE SET (28 Nov 2026, found tracing verify:next-set-now). On a single lift a second tap within the
 * bounce landed on the tick just saved, which holds; on a SUPERSET the first tap moves the button to the partner's set
 * at once (the rounds rule of 27 Nov), so a bounce 300 ms later logged a set of the other exercise that was never done.
 * CSCS: a real next press follows a set of work, never under a second later, so a press inside this window is ignored.
 */
const NEXT_SET_BOUNCE_MS = 1000

/**
 * AFTER THE LAST SET IT IS THE WAY TO FINISH (22 Dec 2026; the button that had carried him through every set vanished and
 * the only Finish was 1,240 px up the page). `workDone`: every working set of the session is logged. It opens the page's
 * own Finish, the one the card's button runs, and never finishes silently. A warm-up he skipped does not keep it back; a
 * working row he added by hand does, because he has just asked for that set.
 */
export function NextSetButton({ root, bottom, workDone, onFinish, onFinishShown }: { root: HTMLElement | null; bottom: string; workDone: boolean; onFinish: () => void; /** Told when it says Finish, so the card's own stands down: one Finish on screen (22 Dec 2026). */ onFinishShown?: (shown: boolean) => void }) {
  const [next, setNext] = useState<NextSet | null>(null)
  const lastPress = useRef(0)

  useEffect(() => {
    if (!root) { setNext(null); return }
    const read = () => setNext(prev => {
      const now = readNextSet(root)
      return prev && now && JSON.stringify(prev) === JSON.stringify(now) ? prev : now
    })
    read()
    const mo = new MutationObserver(read)
    mo.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-next-set', 'data-next-weight', 'data-next-reps', 'data-next-unit', 'data-next-counts', 'data-exercise-now'] })
    return () => mo.disconnect()
  }, [root])

  const finish = workDone && !(next && next.working)
  const says = !!root && finish
  useEffect(() => { onFinishShown?.(says); return () => onFinishShown?.(false) }, [says, onFinishShown])
  if (!root || (!next && !finish)) return null

  const press = () => {
    const now = Date.now()
    if (now - lastPress.current < NEXT_SET_BOUNCE_MS) return
    lastPress.current = now
    // The bounce rule holds here too: a double tap on the last set must not open Finish.
    if (finish || !next) { onFinish(); return }
    const tick = nextSetTick(root)
    if (!tick) return
    if (needsWeight(next) || needsReps(next)) {
      const box = document.getElementById(needsWeight(next) ? next.weightBox : next.repsBox)
      box?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      box?.focus()
      return
    }
    tick.click()
  }

  const { head, tail } = next ? nextSetParts(next) : { head: '', tail: '' }
  return (
    <div
      className="fixed inset-x-0 z-40 px-[22px] pb-3 pt-2.5"
      style={{ bottom, background: 'linear-gradient(to top, var(--background) 70%, transparent)' }}
    >
      {finish || !next ? (
        <Button className="h-[58px] w-full rounded-full text-[1.0625rem] font-semibold" data-testid="finish-fixed" onClick={press}>Finish session</Button>
      ) : (
      <Button className="h-auto min-h-[58px] w-full rounded-full py-1.5 text-[1rem] font-semibold" data-next-set-button aria-label={nextSetLabel(next)} onClick={press}>
        {/* THE LIFT'S NAME IS READ FIRST, AND NOTHING IS EVER CUT (22 Dec 2026: "Log set 2 · I… 20 kg per hand × 15" with
            large text). What does not fit on a line goes on the next one, the weight, its unit and the reps together. */}
        <span className="min-w-0 max-w-full whitespace-normal text-center leading-[1.2]">
          <span data-next-set-head>{head}</span>{tail.startsWith(' ') && ' '}
          <span className={tail.startsWith(' ') ? 'inline-block whitespace-nowrap' : undefined} data-next-set-tail>{tail.trimStart()}</span>
        </span>
      </Button>
      )}
    </div>
  )
}
