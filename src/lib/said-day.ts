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
