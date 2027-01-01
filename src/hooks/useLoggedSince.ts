import { useEffect, useState } from 'react'
import { addDays } from '@/lib/session-move'
import { countsAsSessionLog } from '@/lib/rounds-of'
import { isOwnNumber } from '@/lib/circuit-sets'
import type { LoggedOnDate, LoggedSince } from '@/lib/due-date-rest'

const NONE: LoggedSince = new Map()

/**
 * What she logged on each date from `from` to today, for due-date-rest.ts: a day she trained after her due date keeps its session. Nothing is
 * read until that date has come (nobody else pays for this). A set of a workout of her own is not the plan's.
 */
export function useLoggedSince(profileId: string | undefined, from: string | null, today: string | null, version: number): LoggedSince {
  const [read, setRead] = useState<{ key: string; logged: LoggedSince } | null>(null)
  const key = profileId && from && today && from <= today ? `${profileId}|${from}` : null
  useEffect(() => {
    if (!key || !profileId || !from || !today) return
    let live = true
    const dates: string[] = []
    // (Nine months is past the end of any plan.)
    for (let d = from; d <= today && dates.length < 280; d = addDays(d, 1)) dates.push(d)
    void (async () => {
      const [{ getSetsForDates }, { readCardioLogs }] = await Promise.all([import('@/lib/set-log-store'), import('@/lib/cardio-log-store')])
      const [sets, cardio] = await Promise.all([getSetsForDates(profileId, dates), readCardioLogs(profileId, { from, to: today })])
      const out = new Map<string, LoggedOnDate>()
      for (const date of dates) {
        const done = new Map<string, number>()
        for (const l of sets.get(date) ?? []) if (l.exercise_name && !l.is_warmup && !isOwnNumber(l.set_number)) done.set(l.exercise_name, (done.get(l.exercise_name) ?? 0) + 1)
        const activity = cardio.rows.some(l => l.date === date && countsAsSessionLog(l))
        if (done.size > 0 || activity) out.set(date, { sets: done, activity })
      }
      if (live) setRead({ key, logged: out })
    })().catch(err => console.warn('[due-date] what was logged since could not be read', err))
    return () => { live = false }
  }, [key, profileId, from, today, version])
  return read && read.key === key ? read.logged : NONE
}
