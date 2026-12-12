// test:watch-pauses — THE PHONE'S HALF OF A WATCH WORKOUT'S PAUSES (B11, the lead's review S4, 29 Nov 2026).
// The watch sends its real End, the time moving and the pauses. The phone's time-in-zones (heart-series heartZones,
// drawn by WorkoutFigures) leaves a pause out and never holds a reading across one; a call with no pauses is exactly
// as before. The bridge reads the new fields, and an older watch's message (neither field) as before. The logging
// itself is driven on the whole app by verify:watch-sets §9.
import { heartZones, type HeartReading } from '../src/lib/heart-series'
import { watchPauses } from '../src/lib/watch-bridge'

let ran = 0, failures = 0
const check = (label: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.log(`  FAIL: ${label}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}
const t0 = Date.parse('2026-11-29T09:00:00Z')
const at = (s: number) => new Date(t0 + s * 1000).toISOString()
const min = (m: number) => m * 60_000

console.log('\n1. Time in zones leaves a pause out')
{
  // 20 minutes: zone 2 (120 of 200) every 10 s for 5 minutes, paused 5:00-15:00 with readings of 185 (zone 5) arriving
  // all through it, then zone 2 again from 15:00 to 20:00.
  const samples: HeartReading[] = []
  for (let s = 0; s < 300; s += 10) samples.push({ at: at(s), bpm: 120 })
  for (let s = 300; s < 900; s += 10) samples.push({ at: at(s), bpm: 185 })
  for (let s = 900; s <= 1200; s += 10) samples.push({ at: at(s), bpm: 120 })
  const start = new Date(t0), end = new Date(t0 + min(20))
  const pauses = [{ start: t0 + min(5), end: t0 + min(15) }]
  const z = heartZones(samples, start, end, { maxBpm: 200 }, pauses)
  check('the 10 paused minutes add nothing to zone 5', z?.ms?.[4] === 0, z?.ms)
  check('zone 2 is the 10 minutes moving, the reading before the pause stopping at it', z?.ms?.[1] === min(10), z?.ms)
  const old = heartZones(samples, start, end, { maxBpm: 200 })
  check('the same readings with no pauses given are read exactly as before (zone 5 counted)', (old?.ms?.[4] ?? 0) > min(9), old?.ms)
  // A pause with no readings in it: the last reading before is never held across it.
  const quiet = samples.filter(r => { const s = (Date.parse(r.at) - t0) / 1000; return s < 300 || s >= 900 })
  const zq = heartZones(quiet, start, end, { maxBpm: 200 }, pauses)
  const zqOld = heartZones(quiet, start, end, { maxBpm: 200 })
  check('a quiet pause: the reading before it is not held across it (10 minutes, not 15)', zq?.ms?.[1] === min(10), zq?.ms)
  check("...where with no pauses the reading before is held up to 5 minutes, as before (14:50)", zqOld?.ms?.[1] === min(10) + 290_000, zqOld?.ms)
  // Coverage: 10 minutes of readings in a 20-minute window with 10 paused covers the time moving, so a chart is drawn.
  // Coverage binds here: 9 of the 10 minutes moving have readings (the first minute none), under half the 20-minute
  // window but well over half the time moving.
  const late = quiet.filter(r => (Date.parse(r.at) - t0) / 1000 >= 60)
  check('the pause leaves the span too, so a paused workout\'s readings still cover it (9 of 10 minutes moving)', heartZones(late, start, end, { maxBpm: 200 }, pauses) != null)
}

console.log('\n2. The bridge reads the new fields, and an older watch as before')
{
  const s = t0, e = t0 + min(20)
  const w = watchPauses({ movingMs: min(15), pauses: [[s + min(5), s + min(10)]] }, s, e)
  check('the time moving and the pause are read', w.movingMs === min(15) && w.pauses.length === 1 && w.pauses[0].start === s + min(5), w)
  const old = watchPauses({}, s, e)
  check('an older watch: neither field, so the End is the end and nothing is paused', old.movingMs == null && old.pauses.length === 0, old)
  const bad = watchPauses({ movingMs: min(25), pauses: [[s - 1000, s + 1000], [s + min(12), s + min(11)], 'x', [s + min(2), e + 1]] }, s, e)
  check('a time moving longer than the workout, and pauses outside it or backwards, are not believed', bad.movingMs == null && bad.pauses.length === 0, bad)
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} failure(s)`); process.exit(1) }
console.log('A watch workout\'s pauses are left out of the phone\'s zones and minutes.')
