// ---------------------------------------------------------------------------
// HIS WORDS SAY WHICH DAY, WHEN THEY POINT BACK (the lead's check of the merged B1 round, 29 Nov 2026). Since B1 a bare
// weekday is the COMING one, so "make yesterday a cardio session" said on a Wednesday, sent by the coach as "Tuesday",
// became NEXT Tuesday's card: the wrong day, offered with Apply. When his own message says "yesterday" or "last
// Tuesday", the day the coach named is read as that day gone by, so every edit refuses it in its own words.
// Only ever pointing BACK: his words never move a day forward, and a day he did not point back at is left as sent.
// ---------------------------------------------------------------------------
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

export function dayArgInHisWords(dayArg: string, said: string | null | undefined, todayDate: string): string {
  const arg = dayArg.trim().toLowerCase()
  const words = String(said ?? '').toLowerCase()
  const today = new Date(`${todayDate}T12:00:00`)
  if (Number.isNaN(today.getTime())) return dayArg
  const yesterdayName = WEEKDAYS[(today.getDay() + 6) % 7]
  // "yesterday" (his word, or the coach's): the day just gone, said as "last <its weekday>" for the resolver.
  if (arg === 'yesterday' || (/\byesterday\b/.test(words) && (arg === '' || arg === yesterdayName))) return `last ${yesterdayName}`
  // "last Tuesday" in his words, "Tuesday" from the coach: the one gone by.
  const lastNamed = /\blast\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/.exec(words)?.[1]
  if (lastNamed && arg.replace(/^(?:this|on)\s+/, '') === lastNamed) return `last ${lastNamed}`
  return dayArg
}

/**
 * Is the lift he named MISSING from today, so the swap may go to the next day that holds it (his device check, 29 Nov
 * 2026)? Only when today has no session to look in, or nothing on it answers to the name. A name that fits two of
 * today's lifts, or a near-copy of one, is asked about today ("which one?"), never answered on another day (the lead's
 * review of round 6, SHOULD 5).
 */
export function liftMissingToday(todayResolved: boolean, onToday: { ok: boolean; reason?: string } | null): boolean {
  return !todayResolved || (!!onToday && !onToday.ok && onToday.reason === 'no_exercise')
}
