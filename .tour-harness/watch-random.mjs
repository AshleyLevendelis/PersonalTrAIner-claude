// ---------------------------------------------------------------------------
// ONE LONG SESSION, TAPPED AT RANDOM ON THE WATCH AND THE PHONE AT ONCE (verify:watch-joined part D; the third round, 23 Dec
// 2026). The one before this waited for both to agree before each tap on the phone, compared only the end, and let eight of
// nine deliberate breaks through. This one taps while sets are still on their way, on the plan's session and on a workout of
// his own, deletes and undoes, leaves the phone's app closed or the phone out of reach, lets minutes go by, and half of the
// sessions end with the phone shut until the next day.
//
// IT KEEPS ITS OWN ACCOUNT of every set he did (who logged it, on which lift, at what numbers, when, and whether it was taken
// back), and holds both to it all the way through, not only at the end:
//   - after every tap and every note: the watch's count is the phone's last word plus its own sets not yet named as saved,
//     and on a lift he has not touched on the phone since both were last quiet, the sets he has done, no more and no fewer;
//   - a weight or a count he set on the watch is still there until he logs it, whatever arrives meanwhile;
//   - whenever both are quiet: the phone holds exactly the sets he did, each once, at the numbers on the screen he tapped,
//     done when he tapped; the watch counts the same; what is not in is asked about, and says so on both.
// The account stops at the first thing wrong, with the taps that led there.
// ---------------------------------------------------------------------------

/** The plan's session, ended live or the next day; and a workout of his own, the same. Odd: ends the next day. Over 100: his own. */
export const SEEDS = [2, 6, 16, 3, 11, 17, 104, 120, 103, 115]

export async function randomSession(seed, h) {
  const { w, see, ev, check, settle, toWatch, toPhone, wait, day } = h
  const own = seed >= 100, late = seed % 2 === 1
  let r = (seed * 7919 + 13) & 0x7fffffff
  const rnd = n => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return (r >>> 8) % n }
  await h.morning(own ? '&today-swapped&own-hotel' : '')

  /** Every set he did: { id (the watch's own, null for the phone's), lift, line, at, warm, state: 'in' | 'back' }. */
  const did = [], taps = []
  /** Sets and Undos the watch has kept and the phone has not named: id -> { lift, n }. */
  const unsaid = new Map()
  /** Numbers he has set on the watch and not logged yet. */
  let typed = null
  /** Lifts he has touched on the phone since both were last quiet: the next note may rightly clear what he set on the watch. */
  const onPhone = new Set()
  let wrong = null
  const count = { undo: 0, phone: 0, deleted: 0, away: 0, shut: 0, together: 0, asked: 0 }
  const fail = (what, detail) => { wrong ??= { what, detail, taps: taps.slice(process.env.WATCH_TRACE ? 0 : -14) } }
  const live = () => did.filter(x => x.state === 'in' && !x.warm)

  // -------------------------------------------------------------------------------------- what the watch should count
  let read = 0
  const hear = async newest => {
    await toWatch(newest)
    for (const note of h.notes().slice(read)) for (const id of note.acked ?? []) { const u = unsaid.get(id); if (u?.undoes) unsaid.delete(u.undoes); unsaid.delete(id) }
    read = h.notes().length
    await count_(await see(), 'a note from the phone')
  }
  const said = lift => (h.notes().at(-1)?.exercises ?? []).find(e => e.name === lift)
  const count_ = (s, after) => {
    for (const l of s.lifts ?? []) {
      const e = said(l.name); if (!e || h.notes().at(-1).date !== s.date) continue
      const want = Math.max(0, Math.min(l.sets, e.done + [...unsaid.values()].filter(u => u.lift === l.name).reduce((n, u) => n + u.n, 0)))
      const his = Math.min(l.sets, live().filter(x => x.lift === l.name).length)
      // (A lift with a set past its plan has a row the phone does not count.)
      if (!onPhone.has(l.name) && e.done < e.sets && l.done !== his) fail(`the watch's count against what he has done, after ${after}`, { lift: l.name, watch: l.done, did: his, phone: e.done })
      if (l.done !== want) fail(`the watch's count after ${after}`, { lift: l.name, watch: l.done, should: want, phone: e.done })
    }
    if (typed && s.lift === typed.lift && !s.warmUp && (typed.kg != null && s.kg !== typed.kg || typed.reps != null && s.reps !== typed.reps)) fail(`the numbers he had set, after ${after}`, { typed, shows: `${s.kg} x ${s.reps}` })
    return s
  }

  // -------------------------------------------------------------------------------------- what the phone should hold
  const rows = async () => (await ev(`(window.__fakeDb.exercise_set_logs ?? []).filter(l => l.session_id !== 'ws-seen').map(l => ({ lift: l.exercise_name, n: l.set_number, warm: !!l.is_warmup, line: (l.weight_kg || l.added_load_kg || 0) + ' x ' + l.reps_completed, at: Date.parse(l.completed_at), week: l.week_number ?? null, day: (window.__fakeDb.workout_sessions ?? []).find(s => s.id === l.session_id)?.date }))`)) ?? []
  const waiting = () => ev(`JSON.parse(localStorage.getItem('fitplan_watch_sets') || '[]').filter(s => !s.undo && !s.effort && !s.warmup).map(s => s.id)`)
  const line = x => `${x.lift} ${x.line}`
  /** What one list has and the other does not, counted. */
  const apart = (want, got) => ({ missing: want.filter(x => got.filter(y => y === x).length < want.filter(y => y === x).length), extra: got.filter(x => want.filter(y => y === x).length < got.filter(y => y === x).length) })
  /** Both quiet: the two compared with the account. */
  const agree = async when => {
    if (wrong) return
    const has = (await rows()).filter(x => !x.warm), wait = await waiting(), s = await see()
    const want = live().filter(x => !wait.includes(x.id))
    const a = has.map(line).sort(), b = want.map(line).sort()
    if (a.join('|') !== b.join('|')) return fail(`the phone's sets, ${when}`, { ...apart(b, a), waiting: wait.length })
    for (const x of want) if (x.id && !has.some(y => line(y) === line(x) && (y.at === x.at || (askedAbout.has(x.id) && y.at > x.at)))) return fail(`when a set was done, ${when}`, { set: line(x), at: x.at, rows: has.filter(y => y.lift === x.lift).map(y => y.at) })
    if (has.some(x => x.day !== day)) return fail(`a set's day, ${when}`, has.filter(x => x.day !== day))
    if (s.date !== day) return
    for (const l of s.lifts) {
      const n = Math.min(l.sets, has.filter(x => x.lift === l.name).length + did.filter(x => wait.includes(x.id) && x.lift === l.name && x.state === 'in').length)
      if (l.done !== n) return fail(`the watch's count, ${when}`, { lift: l.name, watch: l.done, should: n, phone: said(l.name)?.done, unsaid: [...unsaid.values()].filter(u => u.lift === l.name).length })
    }
    const says = Number(/(\d+) sets?/.exec(s.pending)?.[1] ?? 0)
    if (says !== wait.length) return fail(`what the watch says is waiting, ${when}`, { pending: s.pending, waiting: wait.length })
    const asked = await ev(`document.querySelectorAll('[data-watch-set]').length`)
    if (asked < wait.length) return fail(`a set waiting and not said, ${when}`, { waiting: wait.length, asked })
    // The set the watch is on shows the phone's own next numbers, where he has not set any himself.
    const now = h.notes().at(-1)?.now, e = said(s.lift)
    if (now?.kg && e?.id === now.id && !touched.has(s.lift) && !s.warmUp && s.weighed && s.kg !== now.kg) return fail(`the next set's weight, ${when}`, { watch: s.kg, phone: now.kg })
  }
  /** Lifts whose numbers he has set on the watch at some point: they carry to its next sets. */
  const touched = new Set()

  // -------------------------------------------------------------------------------------- his taps on the phone
  const box = lift => `[...document.querySelectorAll('[data-testid="own-lift"]')].find(e => e.dataset.name === ${JSON.stringify(lift)})`
  const sheet = async () => {
    if (await ev(`!!document.querySelector('[data-testid="own-workout"]')`)) return true
    await h.clickAt(`document.querySelector('button[data-testid="own-day-workout"]')`); await wait(700)
    return ev(`!!document.querySelector('[data-testid="own-workout"]')`)
  }
  /** Presses the lift's next tick on the phone, whatever it reads at that moment, and answers with what it read. */
  const tick = async lift => {
    if (own) {
      if (!(await sheet())) return null
      return ev(`(() => { const s = [...(${box(lift)}?.querySelectorAll('[data-testid="own-set"]') ?? [])].find(e => e.dataset.done === 'false'); if (!s) return null
        const v = { w: s.querySelector('[data-testid="own-weight"]').value || 'BW', r: s.querySelector('[data-testid="own-reps"]').value }
        // A row his watch has filled in that very moment takes nothing: the tap only shows it.
        const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_workouts_v1:')), done = () => (localStorage.getItem(k).match(/"done":true/g) ?? []).length, was = done()
        s.querySelector('[data-testid="own-tick"]').click(); return done() > was ? v : null })()`)
    }
    await h.open(lift)
    return ev(`(() => { const t = ${h.row(lift)}?.querySelector('[data-set-tick="open"][data-next-set^="Set "]'); if (!t || t.dataset.nextWeight === '') return null; const v = { w: t.dataset.nextWeight, r: t.dataset.nextReps }; t.click(); return v })()`)
  }
  const remove = async (lift, n) => {
    if (own) { if (!(await sheet())) return false; return ev(`(() => { const b = ${box(lift)}?.querySelector('[aria-label="Undo ${lift} set ${n}"]'); b?.click(); return !!b })()`) }
    await h.open(lift)
    const b = word => `[...(${h.row(lift)}?.querySelectorAll('button[aria-label]') ?? [])].find(b => b.getAttribute('aria-label') === '${word} set ${n}')`
    await ev(`${b('Delete')}?.click()`); await wait(250)
    return ev(`(() => { const x = ${b('Confirm delete')}; x?.click(); return !!x })()`)
  }
  /** What needs him on the phone, answered: a tick that asks "is that right?" pressed again, a row added for one more than the lift has. */
  const askedAbout = new Set()
  const answer = async () => {
    for (const id of await waiting()) askedAbout.add(id)
    for (let i = 0; i < 12; i++) {
      const asks = await ev(`(() => { const e = document.querySelector('[data-watch-set]'); return e ? { lift: e.dataset.watchSet.replace(/:\\d+$/, ''), say: e.textContent } : null })()`)
      if (!asks) return
      count.asked++
      if (/Add a set to save it/.test(asks.say)) {
        if (own) { await sheet(); await ev(`${box(asks.lift)}?.querySelector('[data-testid="own-add-set"]')?.click()`) }
        else { await h.open(asks.lift); await ev(`${h.row(asks.lift)}?.querySelector('[data-testid="add-set"]')?.click()`) }
      } else if (/Tap its tick to save it/.test(asks.say)) { await h.open(asks.lift); await ev(`${h.row(asks.lift)}?.querySelector('[data-set-tick="open"][data-next-set^="Set "]')?.click()`) }
      else return
      await wait(600); await settle(30); await hear()
    }
  }
  /** WATCH_TRACE=1: his own workout's card as the phone keeps it, and what it asks. */
  const trace = async at => { if (process.env.WATCH_TRACE) console.log(`        ${at}: ${await ev(`(() => { const k = Object.keys(localStorage).find(k => k.startsWith('fitplan_own_workouts_v1:')); return JSON.parse(localStorage.getItem(k) || '[]').flatMap(w => w.items.map(i => i.name + ' ' + (i.sets ?? []).map(s => s.setNumber + (s.done ? '+' : '-') + s.reps).join(' '))).join(' | ') + ' ASKS ' + [...document.querySelectorAll('[data-watch-set]')].map(e => e.textContent).join(' / ') })()`)}`) }
  const quiet = async when => { await toPhone(); await settle(); await trace('settled'); await hear(); await answer(); await trace('answered'); onPhone.clear()
    // What stays wrong is wrong: a note still on its way is given a moment.
    for (let i = 0; i < 3 && !wrong; i++) { await agree(when); if (!wrong || i === 2) return; wrong = null; await wait(1500); await settle(); await hear() }
  }

  // -------------------------------------------------------------------------------------- his taps on the watch
  const log = async s => {
    const was = s.lifts.find(l => l.name === s.lift), t = await w('log')
    if (!t.logged) return fail('a set the watch did not take', s)
    did.push({ id: t.id, lift: s.lift, line: `${s.kg} x ${s.reps}`, at: await h.setAt(t.id), state: 'in' })
    unsaid.set(t.id, { lift: s.lift, n: 1 })
    typed = null
    taps.push(`log ${s.lift} ${s.kg} x ${s.reps}`)
    const now = count_(t.screen, 'a set logged on it').lifts.find(l => l.name === s.lift)
    if (now.done !== Math.min(was.sets, was.done + 1)) fail('the count as he logs a set', { was, now })
  }
  const undo = async s => {
    const can = s.lifts.filter(l => l.undo && l.done > 0), l = can[rnd(can.length || 1)]
    if (!l) return
    const x = did.find(d => d.id === l.undo), t = await w('undo', { name: l.name })
    if (x) x.state = 'back'
    unsaid.set(t.id, { lift: l.name, n: -1, undoes: l.undo })
    typed = null
    count.undo++; taps.push(`undo ${l.name}${x ? ` ${x.line}` : ''}`)
    const now = count_(t.screen, 'an Undo').lifts.find(y => y.name === l.name)
    if (now.done !== l.done - 1 && l.done < l.sets) fail('the count as he takes a set back', { was: l, now })
  }
  const set = async (s, kind, v) => {
    const clean = ![...unsaid.values()].some(u => u.lift === s.lift) && !onPhone.has(s.lift)
    touched.add(s.lift)
    const now = (await w(kind, { v })).screen
    typed = clean || typed?.lift === s.lift ? { ...(typed?.lift === s.lift ? typed : { lift: s.lift }), [kind]: v } : null
    count_(now, 'he set it')
    taps.push(`${kind} ${v}`)
  }
  /** One tap on the watch, of those a workout is made of. */
  const wrist = async (s, roll) => {
    if (s.warmUp) {
      if (rnd(3)) { const at = did.length; await w('warmUp'); did.push({ id: `warm-${at}`, lift: s.lift, line: '', warm: true, state: 'in' }); taps.push(`warm-ups ${s.lift}`) } else { await w('skipWarmUp'); taps.push('skip warm-ups') }
    } else if (roll < 50 && s.lift) await log(s)
    else if (roll < 66 && s.weighed) await set(s, 'kg', own || rnd(9) ? Math.round((base(s) + s.step * (rnd(4) - 1)) * 10) / 10 : base(s) * 2) // now and then one the phone asks about
    else if (roll < 76 && s.lift) await set(s, 'reps', Math.max(3, s.reps - 1 + rnd(3)))
    else if (roll < 86) { const l = s.lifts[rnd(s.lifts.length)]; if (l.done < l.sets) { await w('choose', { name: l.name }); typed = null; taps.push(`choose ${l.name}`) } }
    else await undo(s)
  }
  /** Near the lift's own weight. */
  const first = {}
  const base = s => (first[s.lift] ??= s.kg)

  // -------------------------------------------------------------------------------------- the session
  await hear()
  const steps = late ? 34 : 52
  for (let i = 0; i < steps && !wrong; i++) {
    const s = await see(), roll = rnd(100)
    if (process.env.WATCH_TRACE) console.log(`      ${taps.at(-1) ?? 'the start'} | ${(await rows()).filter(x => !x.warm).map(x => `${x.lift.slice(0, 8)} ${x.n}: ${x.line}`).join(', ')} | ${JSON.stringify(live().map(line))}`)
    if (!s.lift && !s.lifts?.some(l => l.done > 0)) break
    if (roll < 52) await wrist(s, rnd(100))
    else if (roll < 66) { // THE PHONE'S OWN TICK, whatever is on its way
      // On his own small workout, a lift with a set left: most rolls landed on a full one, and some sessions never tapped the phone.
      const left = own ? s.lifts.filter(x => x.done < x.sets) : [], from = left.length ? left : s.lifts, l = from[rnd(from.length)]
      if (rnd(3) === 0) await toPhone()
      const had = [...unsaid.values()].length > 0, v = await tick(l.name)
      if (v) { did.push({ id: null, lift: l.name, line: `${v.w === 'BW' ? 0 : Number(v.w)} x ${v.r}`, state: 'in' }); count.phone++; count.together += had ? 1 : 0; onPhone.add(l.name); if (typed?.lift === l.name) typed = null; taps.push(`phone logs ${did.at(-1).lift} ${did.at(-1).line}${had ? ' (sets on their way)' : ''}`) }
      if (rnd(2)) await wait(300)
    } else if (roll < 74) { // ...and its Delete
      const all = (await rows()).filter(x => !x.warm), x = all[rnd(all.length || 1)]
      if (x && await remove(x.lift, x.n)) {
        // One the watch has taken back already, its Undo still on its way, is off once.
        const it = did.find(d => d.id && d.at === x.at && d.lift === x.lift) ?? did.find(d => d.state === 'in' && !d.warm && !d.id && line(d) === line(x)) ?? did.find(d => d.state === 'in' && !d.warm && line(d) === line(x))
        if (it) it.state = 'back'
        onPhone.add(x.lift); if (typed?.lift === x.lift) typed = null
        count.deleted++; taps.push(`phone deletes ${line(x)} (row ${x.n})`)
        await wait(400)
      }
    } else if (roll < 78 && !own) { // a number changed in its box, not logged
      const l = s.lifts[rnd(s.lifts.length)]; await h.open(l.name)
      const v = await ev(`(() => { const t = ${h.row(l.name)}?.querySelector('[data-set-tick="open"][data-next-set^="Set "]'), i = document.getElementById(t?.dataset.nextRepsBox ?? ''); if (!i) return null; const v = String(Math.max(3, Number(t.dataset.nextReps) - 1)); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); return v })()`)
      if (v) { onPhone.add(l.name); if (typed?.lift === l.name) typed = null; taps.push(`phone's box for ${l.name} reads ${v}`) }
    } else if (roll < 84) { const v = !h.inReach(); await h.reach(v); if (!v) count.away++; taps.push(v ? 'back in reach' : 'out of reach'); if (v) await hear(rnd(2)) }
    else if (roll < 87) { await h.shut(); await h.openApp('exercise', false); count.shut++; taps.push('phone app closed and opened') }
    else if (roll < 90) { await h.minute(); await hear(); taps.push('a minute on') }
    else if (roll < 93) { if (h.inReach()) { await toPhone(); taps.push('the watch is heard') } }
    else if (roll < 96) { await hear(rnd(2)); taps.push('the phone is heard') }
    else if (h.inReach()) { await quiet(`after ${taps.length} taps`); taps.push('both quiet') }
  }
  if (!late) {
    await h.reach(true); await quiet('at the end')
    await w('end'); await toPhone(); await settle(); await hear()
  }

  // -------------------------------------------------------------------------------------- ...or found the next day
  let lateSays = '', keptBack = []
  if (late && !wrong) {
    await h.reach(true); await quiet('before the phone is shut')
    const before = (await rows()).map(line).sort().join('|'), row = await h.closed(), ids = new Set(did.filter(x => x.id).map(x => x.id))
    await h.shut(); const shutAt = h.now()
    for (let i = 0; i < 26 && !wrong; i++) { const s = await see(); if (!s.lift) break; await wrist(s, rnd(100)); if (i === 12) await h.later(12.4) } // ...past midnight
    if (rnd(4)) await w('end')
    await h.arrive(await h.sent())
    await h.later(20); await h.openApp(['home', 'exercise', 'nutrition'][rnd(3)]); await settle(20)
    // The day's last ten seconds hold what was done after midnight (watch-placed.ts watchSetTime).
    const last = Date.parse(`${day}T23:59:50`), inItsDay = at => (at <= last ? at : last + Math.round((at - last) / 8640))
    lateSays = await h.lateLine()
    // The ones it asks about are not in yet; his word saves each.
    const asks = () => [...lateSays.matchAll(/^From your watch: .* Is that right\?$/gm)].length
    for (let i = 0; i < 8 && asks(); i++) {
      const n = asks(), rowsThen = (await rows()).length
      count.asked++; await h.press('Save it'); await settle(20); lateSays = await h.lateLine()
      if (asks() !== n - 1 || (await rows()).length !== rowsThen + 1) { fail('his word on one asked about', lateSays); break }
    }
    const has = (await rows()).filter(x => !x.warm), fresh = live().filter(x => x.id && !ids.has(x.id))
    // Each set has a row of its own: two alike within a few seconds after midnight share a moment, so rows are counted off.
    const free = [...has], rowOfIts = x => { const i = free.findIndex(y => y.lift === x.lift && y.at === inItsDay(x.at) && y.line === x.line); return i >= 0 && !!free.splice(i, 1) }
    keptBack = fresh.filter(x => !rowOfIts(x))
    const n = Number(/^(\d+) sets? from your watch saved to Wednesday/m.exec(lateSays)?.[1] ?? 0), left = [...lateSays.matchAll(/(\d+) sets? from your watch (?:wasn't|weren't) saved/g)].reduce((a, m) => a + Number(m[1]), 0)
    const twice = free.filter(y => fresh.some(x => y.lift === x.lift && y.at === inItsDay(x.at) && y.line === x.line))
    if (twice.length || has.length !== live().length - keptBack.length) fail('the earlier day\'s sets', { rows: has.length, did: live().length, kept: keptBack.map(line), twice: twice.map(line), ...apart(live().map(line), has.map(line)), lateSays })
    if (n !== fresh.length - keptBack.length || left !== keptBack.length) fail('what the line says', { lateSays, saved: fresh.length - keptBack.length, kept: keptBack.map(line) })
    const full = keptBack.filter(x => has.filter(y => y.lift === x.lift).length < (said(x.lift)?.sets ?? 99))
    if (full.length) fail('a set kept back with a row to go on', full.map(line))
    if (has.some(x => x.day !== day) || has.some(x => x.week !== 3)) fail('the day and plan week of the earlier day\'s sets', has.filter(x => x.day !== day || x.week !== 3))
    const s = await see(); if (s.pending && !keptBack.length) fail('the watch still waits', s.pending)
    // UNDO: the day exactly as it was, or as the app itself closes a day left open: at the last thing done on it before.
    if (n && !wrong) {
      await h.press('Undo'); await wait(1500)
      const after = (await rows()).map(line).sort().join('|'), now = await h.closed()
      const same = !!now?.is_completed === !!row?.is_completed && (now?.finished_at ?? null) === (row?.finished_at ?? null), itself = !row?.is_completed && now?.is_completed && Date.parse(now.finished_at) <= shutAt
      if (after !== before || !(same || itself)) fail('the day after Undo', { before, after, row, now })
    }
  }
  console.log(`    ${own ? 'his own workout' : "the plan's session"}, seed ${seed}: ${taps.length} taps, ${live().length} sets done, ${count.undo} undone, ${count.phone} logged on the phone (${count.together} with sets on their way) and ${count.deleted} deleted there, ${count.asked} asked about, out of reach ${count.away} times, the phone app closed ${count.shut} times${late ? `, the rest found the next day${keptBack.length ? ` (${keptBack.length} kept and said)` : ''}` : ''}`)
  if (wrong) { console.log(`      ${JSON.stringify(wrong)}`); await h.shoot(`watch-joined-random-${seed}`) }
  const about = `${own ? 'his own workout' : "the plan's session"}, ${late ? 'found the next day' : 'live'} (${seed})`
  check(`D. ${about}: the two and his own account agree all the way through`, !wrong, wrong)
  check(`D. ${about}: it was a real one: sets, taps on the phone, Undo or Delete`, live().length >= 6 && count.phone > 0 && count.undo + count.deleted > 0, count)
  const warm = (await rows()).filter(x => x.warm).map(x => `${x.lift} ${x.n}`)
  check(`D. ${about}: no build-up row twice`, new Set(warm).size === warm.length, warm)
}
