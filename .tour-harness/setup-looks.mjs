// verify:setup-looks — SETUP, AS HE SEES IT (22 Dec 2026): his answers' button looks pressable once the boxes are
// filled, an optional question has its Skip whoever worded it, the explanation is the small line, no button sits half
// under the typing box, and the summary opens at its top with Generate in reach. The whole app (app-boot), a stand-in
// coach that words every question itself and so sends no tag for the app to read.
import { readFileSync } from 'fs'
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9995, page: 'app-boot.html', name: 'setup-looks', timeoutMs: 420_000 })
const { ev, check, until, wait, go, send, finish } = d
const AUTO = readFileSync(new URL('../.onb-harness/qa-autocoach.js', import.meta.url), 'utf8')
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.$q = s => document.querySelector(s); window.$all = s => [...document.querySelectorAll(s)]
  window.$box = e => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } : null }
  window.$rgb = (...cs) => { const c = window.__cv ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); c.clearRect(0, 0, 1, 1); for (const s of cs) { c.fillStyle = s; c.fillRect(0, 0, 1, 1) } return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3) }
  window.$ratio = (a, b) => { const L = c => { const l = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * l[0] + .7152 * l[1] + .0722 * l[2] }; const p = L(a), q = L(b); return (Math.max(p, q) + .05) / (Math.min(p, q) + .05) }
  window.$onTop = e => { const r = e?.getBoundingClientRect(); if (!r?.width) return false; const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && (e === t || e.contains(t)) }
` })
const PICK = { fitnessGoal: ['Muscle growth'], trainingExperience: ['Some experience'], equipment: ['Full gym'], trainingDays: ['Mon', 'Wed', 'Fri', 'Sat'], trainingStyle: ['Hybrid'], recoveryCapacity: ['Getting by'], gender: ['Male'], mealsPerDay: ['3 meals'], healthSymptoms: ['None of these', 'Once or twice a week'] }
const CARD = `$all('[data-slot-card]').pop()`
const tapIn = (scope, re) => ev(`(() => { const b = [...(${scope}?.querySelectorAll('button, label, [role=radio], [role=checkbox]') ?? [])].find(e => [e.innerText, e.getAttribute('aria-label')].some(t => ${re}.test((t ?? '').trim()))); b?.click(); return !!b })()`)
const type = async (expr, text) => { await ev(`(() => { const e = ${expr}; if (e) { e.focus(); e.select?.() } })()`); await send('Input.insertText', { text }); await wait(120) }
const BOX = `$q('.ob-composer-fade input')`
const say = async t => { await type(BOX, t); await ev(`$q('button:has(svg.lucide-send)')?.click()`); await wait(1200) }

/** Walks setup to its summary at one phone size, reading each screen once as it opens. */
async function walk(w, h, font) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true })
  await go('&fresh=1&anchor-new&clear-storage'); await until(() => ev(`!!$q('[data-testid="welcome"]')`), v => v, 60)
  await ev(`document.documentElement.style.fontSize = '${font}px'`)
  await ev(`$q('[data-welcome-start]')?.click()`); await until(() => ev(`!!${BOX}`), v => v, 60); await wait(500)
  await ev(AUTO)
  const seen = {}, order = []; let last = '', same = 0, texts = 0
  for (let i = 0; i < 60 && !(await ev(`!!$q('[data-review-row]')`)); i++) {
    const key = await ev(`${CARD}?.getAttribute('data-slot-card') ?? null`)
    if (!key) {
      if (texts++ === 0) { await say('Dan'); continue }
      seen['text'] ??= await ev(`(() => { const h = $q('[data-onboarding-question]'); return { q: h?.innerText ?? '', after: $q('[data-question-after]')?.innerText ?? null, skip: $box($q('[data-onboarding-skip]')) } })()`)
      if (seen['text']?.skip) { await ev(`$q('[data-onboarding-skip]').click()`); await wait(1300); seen.skipped = await ev(`document.body.innerText`) } else await say('none')
      continue
    }
    if (key !== last) {
      same = 0; order.push(key); await wait(500)
      seen[key] = await ev(`(() => { const n = $all('[data-slot-next], [data-slot-save]').pop(), b = $box(n), m = $box(${BOX}); const after = $q('[data-question-after]'); const big = $q('[data-onboarding-question]')
        return { next: b, input: m, words: big?.innerText ?? null, big: big ? parseFloat(getComputedStyle(big).fontSize) : 0, after: after?.innerText ?? null, small: after ? parseFloat(getComputedStyle(after).fontSize) : 0, qTop: big ? big.getBoundingClientRect().top : null } })()`)
    } else if (++same > 3) await ev(`$q('[data-onboarding-skip]')?.click()`)
    last = key
    if (key === 'age') {
      const face = `(() => { const b = [...(${CARD}?.querySelectorAll('button') ?? [])].find(e => e.innerText.trim() === 'Save'); if (!b) return null; const pg = $rgb('#000', getComputedStyle(document.body).backgroundColor); const f = getComputedStyle(b); const i = getComputedStyle(${CARD}.querySelector('input')); return { fill: $ratio($rgb('#000', getComputedStyle(document.body).backgroundColor, f.backgroundImage === 'none' ? f.backgroundColor : (f.backgroundImage.match(/(?:rgb|oklch|oklab|color)[^)]*\\)/)?.[0] ?? f.backgroundColor)), pg), edge: $ratio($rgb('#000', getComputedStyle(document.body).backgroundColor, i.borderTopColor), pg), h: b.getBoundingClientRect().height, disabled: b.disabled } })()`
      seen.empty = await ev(face)
      for (const [k, v] of [['heightCm', '180'], ['weightKg', '82']]) await type(`$q('#slot-${k}')`, v)
      await ev(`(() => { const e = $q('#slot-age') ?? $q('#slot-dateOfBirth'); if (!e) return; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '1990-05-12'); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })) })()`); await wait(300)
      seen.filled = await ev(face)
      if (w === 390 && font === 16) await d.shoot('setup-looks-1-body')
      await tapIn(CARD, /^Save$/); await wait(1200); continue
    }
    for (const l of PICK[key] ?? []) { await tapIn(CARD, new RegExp(`^${l}`)); await wait(150) }
    if (key === 'trainingDays') { await tapIn(`${CARD}?.querySelector('[data-companion]')`, /45/); await wait(150) }
    if ((await ev(`${CARD}?.getAttribute('data-slot-card')`)) === key) {
      const went = await ev(`(() => { const n = ${CARD}.querySelector('[data-slot-next]'); if (n && !n.disabled) { n.click(); return true } return false })()`)
      if (!went && !PICK[key]) await ev(`${CARD}?.querySelector('button')?.click()`)
    }
    await wait(1200)
  }
  console.log(`    screens: ${order.join(' ')}`)
  await wait(900)
  seen.review = await ev(`(() => { const r = $q('[data-testid="onboarding-review"]'), g = $all('button').find(b => /Generate My Plan/.test(b.innerText)); if (!r || !g) return null; const row = r.querySelector('[data-review-row]'), t = $box(row), gb = $box(g); return { first: row.innerText, top: t.t, foot: innerHeight, g: gb, gOnTop: $onTop(g), rowOnTop: $onTop(row), n: r.querySelectorAll('[data-review-row]').length } })()`)
  await d.shoot(`setup-looks-review-${w}-${font}`)
  // To the summary's last row: Generate must not cover it.
  seen.end = await ev(`(async () => { const rows = $all('[data-review-row]'), last = rows[rows.length - 1]; let p = last; while (p && !(p.scrollHeight > p.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; if (p) p.scrollTop = p.scrollHeight; await new Promise(r => setTimeout(r, 300)); return { last: last?.innerText, onTop: $onTop(last) } })()`)
  return seen
}

console.log('\nSETUP, AS HE SEES IT\n')
for (const [w, h, f, name] of [[390, 844, 16, '390'], [360, 740, 16, '360'], [390, 844, 20, 'large text']]) {
  console.log(`  ${name}`)
  const s = await walk(w, h, f)
  check(`S1. Save looks like a button once the boxes are filled, ${name}`, !!s.filled && s.filled.fill >= 3 && !s.filled.disabled && s.filled.h >= 44 && s.empty?.fill < 3, { empty: s.empty, filled: s.filled })
  check(`S2. the boxes have an edge he can see (3:1), ${name}`, (s.empty?.edge ?? 0) >= 3, s.empty?.edge)
  check(`S3. "What do you usually eat?" has a Skip, asked in the coach's own words, ${name}`, /usually eat\?/.test(s.text?.q ?? '') && !!s.text?.skip, s.text)
  check(`S4. ...and it moves him on, ${name}`, !!s.skipped && !/usually eat\?/.test(s.skipped.slice(-400)), s.skipped?.slice(-200))
  for (const [k, ask] of [['injuries', /^Anything I should work around\?$/], ['trainingDays', /\?$/]])
    check(`S5. ${k}: the question is the headline, the explanation a small line, ${name}`, ask.test((s[k]?.words ?? '').replace(/\s+/g, ' ').trim()) && !!s[k].after && s[k].big >= s[k].small * 1.4, s[k])
  const cut = ['injuries', 'trainingDays', 'dietaryPreferences'].filter(k => { const c = s[k]; return !c?.next || (c.next.t < c.input.t && c.next.b > c.input.t) })
  check(`S6. no card's button is half under the typing box, ${name}`, cut.length === 0, cut.map(k => [k, s[k]?.next, s[k]?.input]))
  check(`S7. the summary opens at its top, on the goal, ${name}`, /^Goal/.test(s.review?.first ?? '') && s.review.rowOnTop && s.review.top > 0 && s.review.top < s.review.foot / 2, s.review)
  check(`S8. ...with Generate in sight and tappable, ${name}`, s.review?.gOnTop === true && s.review.g.h >= 44 && s.review.g.b <= s.review.foot, s.review)
  check(`S9. ...and its last row can be read clear of it, ${name}`, s.end?.onTop === true, s.end)
}
// SETUP FROM THE WELCOME SCREEN TO A WALKING PLAN (27 Dec 2026, gp-hold.ts): the same walk, a symptom ticked, and Generate.
console.log('  a symptom ticked')
PICK.healthSymptoms = ['Chest pain or tightness', 'Not at the moment']
const h = await walk(390, 844, 16)
const summary = await ev(`$all('[data-review-row]').map(r => r.innerText.replace(/\\s+/g, ' ')).join(' | ')`)
check('H1. the summary lists both answers', /Health check:? Chest pain or tightness/.test(summary) && /Training now:? Not at the moment/.test(summary), summary.slice(0, 300))
await ev(`window.__before = (window.__fakeDb?.fitness_profiles ?? []).length`)
await ev(`$all('button').find(b => /Generate My Plan/.test(b.innerText))?.click()`)
const weeks = await until(() => ev(`(() => { const me = (window.__fakeDb?.fitness_profiles ?? []).slice(-1)[0]?.id; return (window.__fakeDb?.mesocycle_weeks ?? []).filter(r => r.profile_id === me && window.__fakeDb.fitness_profiles.length > (window.__before ?? 0)).map(r => ({ w: r.week_number, days: r.days, first: r.profile_id })) })()`), v => (v ?? []).length >= 16, 80) ?? []
const days = weeks.flatMap(x => x.days ?? [])
check('H2. the plan it saves is sixteen weeks of easy walks and nothing else', weeks.length === 16 && days.length >= 48 && days.every(d => (d.exercises ?? []).length === 0 && !d.recommendedCardio && d.plannedActivity?.activity === 'Walk'), days.find(d => d.plannedActivity?.activity !== 'Walk'))
const row = await ev(`(() => { const p = (window.__fakeDb?.fitness_profiles ?? []).slice(-1)[0]; return p ? [p.health_symptoms, p.health_symptoms_on, p.current_training, p.gp_cleared_on] : null })()`)
check('H3. the profile keeps the symptom, its day and how often he trains', JSON.stringify(row?.[0]) === '["chest_pain"]' && !!row?.[1] && row?.[2] === 'none' && row?.[3] == null, row)
check('H4. every row of the walk was met', !!h.review)
await finish('Setup reads as it should.')
