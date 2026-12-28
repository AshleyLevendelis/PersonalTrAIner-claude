// ---------------------------------------------------------------------------
// test:report-issue — every tester report also becomes a GitHub issue (his ruling 11 Dec 2026, "Auto to GitHub"), and
// the issue goes when the report goes (his ruling 11 Dec 2026, "Same rules").
//
// Drives _shared/report-issue.ts and report-email's handler with a fake GitHub and a fake database that RECORD what
// they were asked, so the checks read the payloads, not what came back:
//   1. the issue: title, labels per button, the body's facts, the screenshot embedded from the media branch;
//   2. nothing personal: no account id, record id, email address, name, typed value, private tap, error payload;
//   3. no secret, no step; no name read, no issue;
//   4. never twice: the row's number, the marker file, a stale claim, a 5xx that made the issue anyway;
//   5. a GitHub failure never fails the report, and gives its claim back on every road;
//   6. the media branch is made on first use as an orphan;
//   7. the handler: 503 with nothing set up, the background step, the purge kind;
//   8. the purge: the issue deleted, the picture taken out of a rebuilt branch, nothing marked done that is not;
//   9. the wiring: function, migration, backfill, and the app's own picture and tap rules.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join } from 'path'
import {
  fileReportIssue, buildIssue, sha256Hex, purgeReportIssues, MEDIA_BRANCH, STALE_CLAIM_MS,
  type AnyReportRow, type ReportIssueDeps,
} from '../supabase/functions/_shared/report-issue'
import { handleReportEmail } from '../supabase/functions/_shared/report-email'
import { isPrivateForShot } from '../src/components/TesterReport'

const ROOT = join(import.meta.dirname ?? process.cwd(), '..')
let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const b64 = (s: string) => Buffer.from(s).toString('base64')
const unb64 = (s: string) => Buffer.from(s, 'base64').toString()

// A FAKE GITHUB with real memory: a branch (head commit, tree of files), files (refusing to create one that exists, as
// the contents API does: 422 "sha wasn't supplied"), issues, and GraphQL deleteIssue. Every call is recorded.
type Call = { method: string; path: string; body?: unknown }
type FakeOpts = {
  branch?: boolean; failIssue?: number; failAll?: boolean; throwOn?: string; failClaim?: number; claim422Other?: boolean
  conflicts?: number; conflictPath?: string; issueMadeThenFail?: boolean; refuseDelete?: boolean; moveRefOnce?: boolean; failRefMove?: boolean
}
function fakeGitHub(opts: FakeOpts = {}) {
  const calls: Call[] = []
  const files = new Map<string, { sha: string; content: string }>()
  const issues: { number: number; node_id: string; title: string; body: string; labels: string[]; state: string }[] = []
  let branch = opts.branch ?? true
  let head = 'commit0'
  let parents: Record<string, string[]> = { commit0: [] }
  let shaN = 0
  let conflicts = opts.conflicts ?? 0
  let moveOnce = opts.moveRefOnce ?? false
  const newSha = (p: string) => `${p}${++shaN}`
  const touch = () => { const c = newSha('commit'); parents[c] = [head]; head = c }
  const github: ReportIssueDeps['github'] = async (method, path, body) => {
    calls.push({ method, path, body })
    if (opts.throwOn && path.includes(opts.throwOn)) throw new Error('network down')
    if (opts.failAll) return { ok: false, status: 503 }
    const b = (body ?? {}) as Record<string, unknown>
    if (method === 'GET' && path.includes('/git/ref/heads/')) {
      if (!branch) return { ok: false, status: 404 }
      if (moveOnce && calls.filter(c => c.path.includes('/git/ref/heads/')).length === 2) { moveOnce = false; touch() }
      return { ok: true, status: 200, json: { object: { sha: head } } }
    }
    if (method === 'GET' && path.includes('/git/commits/')) return { ok: true, status: 200, json: { tree: { sha: 'tree-of-' + path.split('/').pop() } } }
    if (method === 'GET' && path.includes('/git/trees/')) return { ok: true, status: 200, json: { tree: [...files.entries()].map(([p, f]) => ({ path: p, mode: '100644', type: 'blob', sha: f.sha })) } }
    if (method === 'POST' && path.endsWith('/git/trees')) return { ok: true, status: 201, json: { sha: newSha('tree') } }
    if (method === 'POST' && path.endsWith('/git/commits')) { const c = newSha('commit'); parents[c] = (b.parents as string[]) ?? []; return { ok: true, status: 201, json: { sha: c } } }
    if (method === 'POST' && path.endsWith('/git/refs')) { branch = true; head = String(b.sha); return { ok: true, status: 201 } }
    if (method === 'PATCH' && path.includes('/git/refs/heads/')) {
      if (opts.failRefMove) return { ok: false, status: 422 }
      head = String(b.sha)
      // The rebuilt tree is what the fake's POST trees was given: keep only those files.
      const lastTree = [...calls].reverse().find(c => c.method === 'POST' && c.path.endsWith('/git/trees'))
      const keep = new Set(((lastTree?.body as { tree?: { path: string }[] })?.tree ?? []).map(e => e.path))
      for (const p of [...files.keys()]) if (!keep.has(p)) files.delete(p)
      return { ok: true, status: 200 }
    }
    const cm = path.match(/\/contents\/([^?]+)/)
    if (cm) {
      if (!branch) return { ok: false, status: 404 }
      const p = cm[1]
      if (method !== 'GET' && conflicts > 0 && (!opts.conflictPath || p.startsWith(opts.conflictPath))) { conflicts--; return { ok: false, status: 409 } }
      if (method === 'GET') { const f = files.get(p); return f ? { ok: true, status: 200, json: { content: f.content, sha: f.sha } } : { ok: false, status: 404 } }
      if (method === 'DELETE') { files.delete(p); touch(); return { ok: true, status: 200 } }
      if (method === 'PUT') {
        if (opts.failClaim && p.startsWith('filed/')) return { ok: false, status: opts.failClaim }
        if (opts.claim422Other && p.startsWith('filed/')) return { ok: false, status: 422, json: { message: 'Validation Failed: path is invalid' } }
        const f = files.get(p)
        if (f && b.sha !== f.sha) return { ok: false, status: 422, json: { message: 'Invalid request.\n\n"sha" wasn\'t supplied.' } }
        const sha = newSha('blob')
        files.set(p, { sha, content: String(b.content) })
        touch()
        return { ok: true, status: f ? 200 : 201, json: { content: { sha } } }
      }
    }
    if (method === 'GET' && /\/issues\?/.test(path)) return { ok: true, status: 200, json: [...issues].reverse() }
    const one = path.match(/\/issues\/(\d+)$/)
    if (one) {
      const i = issues.find(x => x.number === Number(one[1]))
      if (!i) return { ok: false, status: 404 }
      if (method === 'GET') return { ok: true, status: 200, json: i }
      if (method === 'PATCH') { Object.assign(i, b); return { ok: true, status: 200 } }
    }
    if (method === 'POST' && path.endsWith('/issues')) {
      if (opts.failIssue) return { ok: false, status: opts.failIssue }
      const number = issues.length + 101
      issues.push({ number, node_id: `I_${number}`, state: 'open', ...(b as { title: string; body: string; labels: string[] }) })
      if (opts.issueMadeThenFail) return { ok: false, status: 502 }
      return { ok: true, status: 201, json: { number } }
    }
    if (method === 'POST' && path === '/graphql') {
      if (opts.refuseDelete) return { ok: true, status: 200, json: { errors: [{ type: 'FORBIDDEN' }] } }
      const id = (b.variables as { id?: string })?.id
      const at = issues.findIndex(i => i.node_id === id)
      if (at >= 0) issues.splice(at, 1)
      return { ok: true, status: 200, json: { data: { deleteIssue: { clientMutationId: null } } } }
    }
    return { ok: false, status: 400 }
  }
  return { calls, files, issues, github, headParents: () => parents[head] }
}

// A FAKE DATABASE: the row's github_issue, or no column at all (before the migration).
function fakeDb(opts: { column?: boolean } = {}) {
  const column = opts.column ?? true
  const held = new Map<string, number>()
  const writes: { table: string; id: string; issue: number }[] = []
  return {
    held, writes,
    readIssueNumber: async (table: string, id: string) => column ? (held.get(`${table}:${id}`) ?? null) : undefined,
    writeIssueNumber: async (table: string, id: string, issue: number) => { writes.push({ table, id, issue }); if (!column) return false; held.set(`${table}:${id}`, issue); return true },
  }
}

const PROFILE = '9f1c2e4a-1111-4222-8333-444455556666'
const OTHER_ID = '0b3e7d21-aaaa-4bbb-8ccc-1234567890ab'
const SHOT = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=='
const bug: AnyReportRow = {
  id: 'rep-1', profile_id: PROFILE, area: 'exercise', item_label: null,
  note: `Log set did nothing on set ${OTHER_ID}. Email me at sam.jones@example.com, Sam here. \`\`\`code\`\`\` cc @ashley <img src=x>`,
  screen: `exercise/${OTHER_ID}`, screenshot: SHOT,
  recent_events: [
    { at: '2026-12-10T18:01:02Z', kind: 'screen', screen: 'exercise' },
    { at: '2026-12-10T18:01:05Z', kind: 'typed', screen: 'setup', detail: { field: 'What should I call you?', value: 'Sam' } },
    { at: '2026-12-10T18:01:06Z', kind: 'tap', screen: 'profile', detail: { label: 'Yes, since March', private: true } },
    { at: '2026-12-10T18:01:07Z', kind: 'tap', screen: 'profile', detail: { label: 'High blood pressure' } },
    { at: '2026-12-10T18:01:09Z', kind: 'tap', screen: 'exercise', detail: { label: 'Log set 3' } },
    { at: '2026-12-10T18:01:10Z', kind: 'error', screen: 'exercise', detail: { message: 'TypeError: x is undefined. More detail here {"profile":{"weight_kg":82,"name":"Sam"}}' } },
    { at: '2026-12-10T18:01:11Z', kind: 'console_error', screen: 'exercise', detail: { message: 'save failed {"injuries":["knee"]}' } },
  ],
  device: 'Pixel 8 · Android 15', app_version: `index-abc123.js ${OTHER_ID}`, created_at: '2026-12-10T18:01:11Z',
}
const meal: AnyReportRow = { id: 'rep-2', profile_id: PROFILE, area: 'meals', item_label: 'Chicken burrito bowl', note: 'Too much rice', screen: 'nutrition', created_at: '2026-12-10T12:00:00Z' }
const lift: AnyReportRow = { id: 'rep-3', profile_id: PROFILE, area: 'exercise', item_label: 'Lat Pulldown', note: 'Rest is 30s', screen: 'exercise', created_at: '2026-07-10T12:00:00Z' }
const reply: AnyReportRow = { id: 'rep-4', user_id: PROFILE, reason: 'unsafe', reply_text: 'Max out every set, Sam. ```rm -rf``` @team', note: 'scary', created_at: '2026-12-10T09:00:00Z' }

const NOW = Date.parse('2026-12-11T09:00:00Z')
const deps = (gh: ReturnType<typeof fakeGitHub>, db = fakeDb(), over: Partial<ReportIssueDeps> = {}): Partial<ReportIssueDeps> => ({
  token: 't0ken', repo: 'AshleyLevendelis/PersonalTrAIner-claude', github: gh.github, hash: sha256Hex,
  readIssueNumber: db.readIssueNumber, writeIssueNumber: db.writeIssueNumber, readNames: async () => ['Sam'],
  now: () => NOW, sleep: async () => {}, ...over,
})
const sentText = (gh: ReturnType<typeof fakeGitHub>) => JSON.stringify(gh.calls.map(c => c.body ?? null))
const markerOf = (gh: ReturnType<typeof fakeGitHub>, id: string) => { const f = gh.files.get(`filed/${id}.json`); return f ? JSON.parse(unb64(f.content)) : null }

async function main() {
  const hash10 = (await sha256Hex(PROFILE)).slice(0, 10)

  console.log('\n1. One issue per report, saying what the report says')
  {
    const gh = fakeGitHub(); const db = fakeDb()
    const r = await fileReportIssue('tester_report', bug, deps(gh, db))
    const issue = gh.issues[0]
    check('filed, numbered, and the number written to the row', r.result === 'filed' && r.issue === 101 && db.writes[0]?.table === 'tester_reports' && db.writes[0]?.id === 'rep-1' && db.writes[0]?.issue === 101, { r, w: db.writes })
    check('exactly one issue was made', gh.issues.length === 1, gh.issues.length)
    check('the title is the kind, the screen and the first words of the note', /^Bug · exercise\/&lt;id&gt; · Log set did nothing/.test(issue?.title ?? ''), issue?.title)
    check('labels: tester-report plus the kind', JSON.stringify(issue?.labels) === JSON.stringify(['tester-report', 'report:bug']), issue?.labels)
    check('the body has the note, screen, app version, device and the report row id', !!issue && issue.body.includes('Log set did nothing') && issue.body.includes('| Screen | exercise/&lt;id&gt; |')
      && issue.body.includes('index-abc123.js') && issue.body.includes('Pixel 8') && issue.body.includes('tester_reports.id = rep-1'), issue?.body)
    check('...the time in UK time (18:01 GMT in December)', /10 Dec 2026, 18:01 GMT/.test(issue?.body ?? ''), issue?.body.match(/When.*$/m)?.[0])
    check('...and the log lines the report carried, oldest first', /18:01:09 \[exercise\] tapped "Log set 3"[\s\S]*18:01:10 \[exercise\] error: TypeError/.test(issue?.body ?? ''))
    const put = gh.calls.find(c => c.method === 'PUT' && c.path.includes(`/contents/media/rep-1.jpg`))
    check('the screenshot is committed to the media branch, as the image bytes', (put?.body as { branch?: string; content?: string })?.branch === MEDIA_BRANCH && (put?.body as { content?: string })?.content === '/9j/4AAQSkZJRgABAQ==', put)
    check('...and embedded in the issue from there', (issue?.body ?? '').includes(`![screen](https://github.com/AshleyLevendelis/PersonalTrAIner-claude/blob/${MEDIA_BRANCH}/media/rep-1.jpg?raw=true)`), issue?.body)

    const gh2 = fakeGitHub()
    await fileReportIssue('tester_report', meal, deps(gh2))
    await fileReportIssue('tester_report', lift, deps(gh2))
    await fileReportIssue('coach_reply', reply, deps(gh2))
    check('the meal flag, the exercise ⋮ and a coach reply each get their own label', gh2.issues.map(i => i.labels[1]).join(',') === 'report:meal,report:exercise,report:coach-reply', gh2.issues.map(i => i.labels))
    check('...an unsafe reply is flagged first and labelled', gh2.issues[2]?.title.startsWith('⚠️ Coach reply · Unsafe advice') && gh2.issues[2]?.labels.includes('report:unsafe'), gh2.issues[2])
    check('...a coach reply is quoted (the name aside)', (gh2.issues[2]?.body ?? '').includes('> Max out every set, [name].'), gh2.issues[2]?.body)
    check('...a summer report reads BST', /10 Jul 2026, 13:00 BST/.test(gh2.issues[1]?.body ?? ''), gh2.issues[1]?.body.match(/When.*$/m)?.[0])
    check('a report with no screenshot says so and commits no picture', (gh2.issues[0]?.body ?? '').includes('(not included)') && !gh2.calls.some(c => c.path.includes('/contents/media/')))
  }

  console.log('\n2. Nothing personal reaches GitHub, and nothing in it acts as markdown')
  {
    const gh = fakeGitHub()
    await fileReportIssue('tester_report', bug, deps(gh))
    await fileReportIssue('coach_reply', reply, deps(gh))
    const all = sentText(gh) + JSON.stringify(gh.calls.map(c => c.path))
    const body = gh.issues[0]?.body ?? ''
    check('the account id never appears; a short hash of it does', !all.includes(PROFILE) && body.includes(`\`${hash10}\``), hash10)
    check('no record id anywhere: note, screen, version all read "<id>"', !all.includes(OTHER_ID) && /set &lt;id&gt;/.test(body) && /App version \| index-abc123\.js &lt;id&gt;/.test(body), body.match(/.{30}OTHER.{10}/))
    check('no email address', !/sam\.jones@example\.com/.test(all) && body.includes('[email removed]'))
    check('no name: taken out of the note, the reply and the log', !/\bSam\b/.test(all) && body.includes('[name] here'), all.match(/.{20}Sam.{20}/)?.[0])
    check('a typed value is never copied: the field and its length only', body.includes('typed 3 characters into What should I call you?'), body.match(/typed.*$/m)?.[0])
    check('a tap marked private, or naming a health control, reads only "tapped a Profile control"', !/since March|blood pressure/i.test(all) && (body.match(/tapped a Profile control/g) ?? []).length === 2, body.match(/tapped.*$/gm))
    check('an error keeps its first sentence and loses its JSON payload', body.includes('error: TypeError: x is undefined.') && !/weight_kg|injuries|More detail here/.test(body) && body.includes('error: save failed'), body.match(/error:.*$/gm))
    check('the tester\'s words cannot break out: fences escaped, no @mention, no HTML', !/```code/.test(body) && body.includes('\\`\\`\\`code') && !/@ashley/.test(body) && body.includes('@​ashley') && !body.includes('<img'), body.match(/>.*cc.*$/m)?.[0])
    check('...the same in a coach reply', !(gh.issues[1]?.body ?? '').includes('```rm') && !(gh.issues[1]?.body ?? '').includes('@team'), gh.issues[1]?.body)
    check('the token is sent nowhere in a body or a path', !all.includes('t0ken'))
    const bare = buildIssue('tester_report', { ...bug, recent_events: [] }, { accountHash: 'h' })!
    check('...and the scrub runs without a name too (emails and ids still go)', !bare.body.includes('@example.com') && !bare.body.includes(OTHER_ID))
  }

  console.log('\n3. No token, no repository, or no name read: no issue')
  {
    for (const [what, over] of [['token', { token: '' }], ['repository', { repo: '' }]] as const) {
      const gh = fakeGitHub(); const db = fakeDb()
      const r = await fileReportIssue('tester_report', bug, deps(gh, db, over))
      check(`no ${what}: skipped, zero GitHub calls, nothing written`, r.result === 'skipped' && gh.calls.length === 0 && db.writes.length === 0, { r, calls: gh.calls.length })
    }
    const gh = fakeGitHub()
    const r = await fileReportIssue('tester_report', { ...bug, note: '  ' }, deps(gh))
    check('a row that is not a report: skipped before GitHub is touched', r.result === 'skipped' && gh.calls.length === 0, { r, calls: gh.calls.length })
    const gh2 = fakeGitHub()
    const noName = await fileReportIssue('tester_report', bug, deps(gh2, fakeDb(), { readNames: async () => null }))
    check('the name could not be read: the issue waits ("names unavailable"), GitHub never called', noName.result === 'skipped' && (noName as { why: string }).why === 'names unavailable' && gh2.calls.length === 0, { noName, calls: gh2.calls.length })
    const gh3 = fakeGitHub()
    const threw = await fileReportIssue('tester_report', bug, deps(gh3, fakeDb(), { readNames: async () => { throw new Error('db down') } }))
    check('...and a read that throws is the same wait', threw.result === 'skipped' && gh3.calls.length === 0, threw)
    const gh4 = fakeGitHub()
    const none = await fileReportIssue('tester_report', bug, deps(gh4, fakeDb(), { readNames: async () => [] }))
    check('...while "no name given" files', none.result === 'filed', none)
  }

  console.log('\n4. Never filed twice')
  {
    const gh = fakeGitHub(); const db = fakeDb()
    await fileReportIssue('tester_report', bug, deps(gh, db))
    const before = gh.calls.length
    const again = await fileReportIssue('tester_report', bug, deps(gh, db))
    check('a second run, the row holding the number: nothing filed, GitHub not called', again.result === 'already filed' && gh.issues.length === 1 && gh.calls.length === before, { again, calls: gh.calls.length - before })
    const preset = await fileReportIssue('tester_report', { ...bug, github_issue: 7 }, deps(fakeGitHub(), fakeDb()))
    check('a row arriving with a number: nothing filed', preset.result === 'already filed' && (preset as { issue: number }).issue === 7)

    // BEFORE THE MIGRATION: no column to read or write. The marker file is the only memory.
    const gh2 = fakeGitHub(); const noCol = fakeDb({ column: false })
    const first = await fileReportIssue('tester_report', bug, deps(gh2, noCol))
    const second = await fileReportIssue('tester_report', bug, deps(gh2, noCol))
    check('no column yet: the first files and says the number was not written', first.result === 'filed' && (first as { recorded: boolean }).recorded === false && /not written/.test((first as { why?: string }).why ?? ''), first)
    check('...and the second files nothing, finding the number in the marker', second.result === 'already filed' && (second as { issue: number }).issue === 101 && gh2.issues.length === 1, { second, issues: gh2.issues.length })
    check('...the marker holds the issue number', markerOf(gh2, 'rep-1')?.issue === 101, markerOf(gh2, 'rep-1'))
    const later = fakeDb()
    const third = await fileReportIssue('tester_report', bug, deps(gh2, later))
    check('a re-run once the column exists writes the marker\'s number onto the row', third.result === 'already filed' && later.writes[0]?.issue === 101 && gh2.issues.length === 1, { third, w: later.writes })

    // A CLAIM WITH NO NUMBER: fresh (another run is filing) or stale (a run that died).
    const gh3 = fakeGitHub()
    gh3.files.set('filed/rep-1.json', { sha: 'm1', content: b64(JSON.stringify({ report: 'rep-1', issue: null, at: new Date(NOW - 60_000).toISOString() })) })
    const fresh = await fileReportIssue('tester_report', bug, deps(gh3))
    check('a fresh claim by another run: left alone, nothing filed', fresh.result === 'skipped' && gh3.issues.length === 0, fresh)
    gh3.files.set('filed/rep-1.json', { sha: 'm2', content: b64(JSON.stringify({ report: 'rep-1', issue: null, at: new Date(NOW - STALE_CLAIM_MS - 1000).toISOString() })) })
    const stale = await fileReportIssue('tester_report', bug, deps(gh3))
    check('a stale claim (over ten minutes, no number) is taken again and filed', stale.result === 'filed' && gh3.issues.length === 1 && markerOf(gh3, 'rep-1')?.issue === 101, { stale, m: markerOf(gh3, 'rep-1') })
    gh3.files.set('filed/rep-1.json', { sha: 'm3', content: b64(JSON.stringify({ report: 'rep-1', issue: null, at: new Date(NOW - STALE_CLAIM_MS - 1000).toISOString() })) })
    const found = await fileReportIssue('tester_report', bug, deps(gh3))
    check('...but not when an issue with its id already exists: that one is kept, and the marker learns it', found.result === 'already filed' && (found as { issue: number }).issue === 101 && gh3.issues.length === 1 && markerOf(gh3, 'rep-1')?.issue === 101, { found, n: gh3.issues.length })

    const gh4 = fakeGitHub({ claim422Other: true })
    const other = await fileReportIssue('tester_report', bug, deps(gh4))
    check('only "the file exists" counts as claimed: another 422 is a failure, nothing filed', other.result === 'failed' && (other as { why: string }).why === 'GitHub said 422 to the claim' && gh4.issues.length === 0, other)

    const gh5 = fakeGitHub({ issueMadeThenFail: true })
    const made = await fileReportIssue('tester_report', bug, deps(gh5))
    check('a 5xx that made the issue anyway is found by its id, never filed again', made.result === 'filed' && (made as { issue: number }).issue === 101 && gh5.issues.length === 1 && markerOf(gh5, 'rep-1')?.issue === 101, { made, n: gh5.issues.length })
  }

  console.log('\n5. A GitHub failure never fails the report, and every failure gives its claim back')
  {
    const gh = fakeGitHub({ failIssue: 500 }); const db = fakeDb()
    const r = await fileReportIssue('tester_report', bug, deps(gh, db))
    check('the issue refused: failed, nothing written to the row', r.result === 'failed' && db.writes.length === 0, r)
    check('...and the claim is given back, so a later run can file it', !gh.files.has('filed/rep-1.json') && gh.calls.some(c => c.method === 'DELETE' && c.path.includes('filed/rep-1')), [...gh.files.keys()])
    const retry = await fileReportIssue('tester_report', bug, deps(gh, db))
    check('...a retry gets past the claim to the issue again', retry.result === 'failed' && /to the issue/.test((retry as { why: string }).why) && gh.calls.filter(c => c.method === 'POST' && c.path.endsWith('/issues')).length === 2, retry)
    const gc = fakeGitHub({ failClaim: 500 })
    const claimDown = await fileReportIssue('tester_report', bug, deps(gc))
    check('a claim GitHub refuses (not "exists"): failed, no issue made', claimDown.result === 'failed' && gc.issues.length === 0, claimDown)
    let thrown: { result: string } | string
    const gt = fakeGitHub({ throwOn: '/contents/media/' })
    try { thrown = await fileReportIssue('tester_report', bug, deps(gt)) } catch { thrown = 'it threw' }
    check('a throw after the claim: failed, never thrown', typeof thrown === 'object' && thrown.result === 'failed', thrown)
    check('...and the claim is given back on that road too', !gt.files.has('filed/rep-1.json') && gt.calls.some(c => c.method === 'DELETE' && c.path.includes('filed/rep-1')), [...gt.files.keys()])
    const gn = fakeGitHub({ throwOn: '/issues' })
    let noAnswer: { result: string } | string
    try { noAnswer = await fileReportIssue('tester_report', bug, deps(gn)) } catch { noAnswer = 'it threw' }
    check('no answer to the issue at all: failed, never thrown, claim given back', typeof noAnswer === 'object' && noAnswer.result === 'failed' && !gn.files.has('filed/rep-1.json'), noAnswer)

    const gb = fakeGitHub({ conflicts: 2, conflictPath: 'media/' })
    const busy = await fileReportIssue('tester_report', bug, deps(gb))
    check('a busy media branch (409) is tried again: the picture is stored', busy.result === 'filed' && gb.files.has('media/rep-1.jpg') && (gb.issues[0]?.body ?? '').includes('![screen]'), { busy, files: [...gb.files.keys()] })
    const gx = fakeGitHub({ conflicts: 99, conflictPath: 'media/' })
    const noPic = await fileReportIssue('tester_report', bug, deps(gx))
    check('...a picture that cannot be stored says so honestly, and the issue still goes', noPic.result === 'filed' && (gx.issues[0]?.body ?? '').includes('(could not be stored)') && !(gx.issues[0]?.body ?? '').includes('![screen]'), gx.issues[0]?.body.match(/Picture[\s\S]{0,40}/)?.[0])

    const sent: unknown[] = []
    const emailDeps = {
      secret: 's', apiKey: 'k', to: 'owner@example.test', from: 'x',
      send: async (req: unknown) => { sent.push(req); return { ok: true, status: 200 } },
    }
    const down = await handleReportEmail('s', { kind: 'tester_report', record: bug }, {
      ...emailDeps, fileIssue: (k, rec) => fileReportIssue(k, rec as AnyReportRow, deps(fakeGitHub({ failAll: true }))),
    })
    check('report-email with GitHub down: the email still goes, the answer is still 200', down.status === 200 && sent.length === 1 && /^sent; issue failed/.test(down.result), down)
    let threw: { status: number; result: string } | string
    try { threw = await handleReportEmail('s', { kind: 'tester_report', record: bug }, { ...emailDeps, fileIssue: async () => { throw new Error('boom') } }) } catch { threw = 'it threw' }
    check('...and a step that throws is caught too', typeof threw === 'object' && threw.status === 200 && /issue failed/.test(threw.result), threw)
    const order: string[] = []
    await handleReportEmail('s', { kind: 'tester_report', record: bug }, {
      ...emailDeps, send: async () => { order.push('email'); return { ok: true, status: 200 } },
      fileIssue: async (k, rec) => { order.push('issue'); return fileReportIssue(k, rec as AnyReportRow, deps(fakeGitHub())) },
    })
    check('the issue step runs AFTER the email', order.join(',') === 'email,issue', order)
  }

  console.log('\n6. The media branch is made on first use, with none of the app\'s history')
  {
    const gh = fakeGitHub({ branch: false })
    const r = await fileReportIssue('tester_report', bug, deps(gh))
    const commit = gh.calls.find(c => c.path.endsWith('/git/commits'))
    const ref = gh.calls.find(c => c.path.endsWith('/git/refs'))
    check('created as an orphan (a commit with no parents), then filed', r.result === 'filed' && Array.isArray((commit?.body as { parents?: unknown[] })?.parents) && (commit!.body as { parents: unknown[] }).parents.length === 0, commit)
    check('...named tester-reports-media', (ref?.body as { ref?: string })?.ref === `refs/heads/${MEDIA_BRANCH}`, ref)
  }

  console.log('\n7. The handler: nothing set up, the background step, the purge')
  {
    const emailDeps = { secret: 's', apiKey: '', to: '', from: 'x', send: async () => ({ ok: true, status: 200 }) }
    const neither = await handleReportEmail('s', { kind: 'tester_report', record: bug }, emailDeps)
    check('neither email nor GitHub set up: 503 "not set up"', neither.status === 503 && neither.result === 'not set up', neither)
    const gh = fakeGitHub()
    const noMail = await handleReportEmail('s', { record: reply }, { ...emailDeps, fileIssue: (k, rec) => fileReportIssue(k, rec as AnyReportRow, deps(gh)) })
    check('no email, GitHub set up: the coach-reply report is still filed', noMail.status === 200 && gh.issues.length === 1 && gh.issues[0].labels.includes('report:coach-reply'), noMail)
    const deferred: Promise<unknown>[] = []
    const gh2 = fakeGitHub()
    const bg = await handleReportEmail('s', { kind: 'tester_report', record: bug }, {
      ...emailDeps, fileIssue: (k, rec) => fileReportIssue(k, rec as AnyReportRow, deps(gh2)), defer: w => { deferred.push(w) },
    })
    check('with a background runner, the answer goes back before the issue is filed', bg.status === 200 && /background/.test(bg.result) && deferred.length === 1, bg)
    await Promise.all(deferred)
    check('...and the issue is filed in the background', gh2.issues.length === 1, gh2.issues.length)
    const gh5 = fakeGitHub()
    const refused = await handleReportEmail('wrong', { kind: 'tester_report', record: bug }, { ...emailDeps, fileIssue: (k, rec) => fileReportIssue(k, rec as AnyReportRow, deps(gh5)) })
    check('without the shared secret: refused, and GitHub never called', refused.status === 401 && gh5.calls.length === 0, refused)
    const digest = await handleReportEmail('s', { kind: 'digest' }, { ...emailDeps, readEvents: async () => [], fileIssue: async () => ({ result: 'filed' }) })
    check('the daily summary still needs the email (it is not a report)', digest.status === 503, digest)
    let purged = 0
    const purge = await handleReportEmail('s', { kind: 'purge_issues' }, { ...emailDeps, purgeIssues: async () => { purged++; return { status: 200, result: '1 of 1 deleted' } } })
    check('kind "purge_issues" runs the purge, email or not', purge.status === 200 && purged === 1, purge)
    const noPurge = await handleReportEmail('s', { kind: 'purge_issues' }, emailDeps)
    check('...and says "not set up" without GitHub', noPurge.status === 503, noPurge)
  }

  console.log('\n8. The purge: the issue deleted, the picture gone from the branch, nothing marked done that is not')
  {
    const gh = fakeGitHub()
    await fileReportIssue('tester_report', bug, deps(gh))
    await fileReportIssue('tester_report', meal, deps(gh))
    gh.files.set('README.md', { sha: 'readme', content: b64('x') })
    const { outcomes, media } = await purgeReportIssues([{ id: 1, report_id: 'rep-1', report_table: 'tester_reports', issue_number: null }], deps(gh))
    check('the issue is deleted (number read from its marker; GraphQL deleteIssue with its node id)', outcomes[0]?.done === true && !gh.issues.some(i => i.number === 101)
      && gh.calls.some(c => c.path === '/graphql' && (c.body as { variables?: { id?: string } })?.variables?.id === 'I_101'), outcomes)
    check('...the other report\'s issue stays', gh.issues.some(i => i.number === 102))
    check('the picture and marker are gone from the branch; the other report\'s and the README stay', !gh.files.has('media/rep-1.jpg') && !gh.files.has('filed/rep-1.json') && gh.files.has('filed/rep-2.json') && gh.files.has('README.md'), { files: [...gh.files.keys()], media })
    check('...in one fresh orphan commit, the branch force-moved to it (no older commit holds the picture)', (gh.headParents() ?? ['x']).length === 0
      && gh.calls.some(c => c.method === 'PATCH' && c.path.endsWith(`/git/refs/heads/${MEDIA_BRANCH}`) && (c.body as { force?: boolean })?.force === true), gh.headParents())
    const again = await purgeReportIssues([{ id: 2, report_id: 'rep-1', report_table: 'tester_reports', issue_number: 101 }], deps(gh))
    check('an issue already gone counts as done', again.outcomes[0]?.done === true, again.outcomes)
    const none = await purgeReportIssues([{ id: 3, report_id: 'never-filed', issue_number: null }], deps(gh))
    check('a report that never got an issue is done', none.outcomes[0]?.done === true, none.outcomes)

    const gr = fakeGitHub({ refuseDelete: true })
    await fileReportIssue('tester_report', meal, deps(gr))
    const refused = await purgeReportIssues([{ id: 4, report_id: 'rep-2', issue_number: 101 }], deps(gr))
    check('deleting refused: closed, title and body blanked, only the tester-report label left, and still queued (not done)', refused.outcomes[0]?.done === false && gr.issues[0]?.state === 'closed'
      && !/rice/i.test(gr.issues[0]?.body ?? '') && gr.issues[0]?.title === 'Deleted report' && JSON.stringify(gr.issues[0]?.labels) === '["tester-report"]', { o: refused.outcomes, i: gr.issues[0] })
    const gmv = fakeGitHub({ moveRefOnce: true })
    gmv.files.set('media/rep-1.jpg', { sha: 'p', content: 'x' })
    gmv.files.set('media/rep-9.jpg', { sha: 'q', content: 'y' })
    const moved = await purgeReportIssues([{ id: 6, report_id: 'rep-1', issue_number: null }], deps(gmv))
    const patches = gmv.calls.filter(c => c.method === 'PATCH' && c.path.includes('/git/refs/heads/')).length
    const builds = gmv.calls.filter(c => c.method === 'POST' && c.path.endsWith('/git/commits')).length
    check('a branch that moved while it was rebuilt is rebuilt again before the force move', moved.outcomes[0]?.done === true && builds === 2 && patches === 1 && !gmv.files.has('media/rep-1.jpg') && gmv.files.has('media/rep-9.jpg'), { builds, patches })
    for (const [how, o] of [['refused', { failRefMove: true }], ['threw', { throwOn: '/git/trees/' }]] as const) {
      const gfail = fakeGitHub(o)
      gfail.files.set('media/rep-1.jpg', { sha: 'p', content: 'x' })
      const mediaDown = await purgeReportIssues([{ id: 7, report_id: 'rep-1', issue_number: null }], deps(gfail))
      check(`a branch that cannot be rebuilt (${how}) leaves the report queued (the picture is still there)`, mediaDown.outcomes[0]?.done === false && /could not be rebuilt/.test(mediaDown.media), mediaDown)
    }
  }

  console.log('\n9. The wiring')
  {
    const strip = (s: string) => s.replace(/(^|\s)\/\/.*$/gm, '$1')
    const stripSql = (s: string) => s.replace(/--.*$/gm, '')
    const index = strip(readFileSync(join(ROOT, 'supabase/functions/report-email/index.ts'), 'utf8'))
    check('report-email passes the issue step in, only when GitHub is set up', /fileIssue:\s*issueReady\(\)\s*\?\s*\(kind, record\)\s*=>\s*fileReportIssue\(/.test(index))
    check('...configured by the two function secrets, by name', /Deno\.env\.get\("GITHUB_REPORTS_TOKEN"\)/.test(index) && /Deno\.env\.get\("GITHUB_REPORTS_REPO"\)/.test(index))
    check('...runs it in the background with EdgeRuntime.waitUntil', /EdgeRuntime/.test(index) && /defer:\s*waitUntil/.test(index))
    check('...a failed name read is null, never "no name"', /readNames:[\s\S]{0,200}?return null;[\s\S]{0,200}?if \(!r\.ok\) return null;/.test(index))
    check('...the purge reads the queue and removes a row only when done', /report_issue_deletions\?select=\*/.test(index) && /if \(o\.done\) await fetch\(at, \{ method: "DELETE"/.test(index))
    check('...its database reads name no column (select=*)', /rest\/v1\/\$\{table\}\?select=\*&/.test(index) && /fitness_profiles\?select=\*&/.test(index)
      && !/rest\/v1\/(\$\{table\}|fitness_profiles|tester_reports|coach_reply_reports|report_issue_deletions)\?select=(?!\*)/.test(index))
    check('...it logs a number not written back, and never logs the token', /was not written to/.test(index) && !/console\.log\([^)]*token/i.test(index))
    const sql = stripSql(readFileSync(join(ROOT, 'supabase/migrations/20261211120000_report_github_issue.sql'), 'utf8'))
    check('the migration adds a nullable github_issue to both report tables', /ALTER TABLE tester_reports ADD COLUMN IF NOT EXISTS github_issue integer NULL/.test(sql) && /ALTER TABLE coach_reply_reports ADD COLUMN IF NOT EXISTS github_issue integer NULL/.test(sql))
    check('...queues a deletion from BOTH report tables (test:rls-local §15 runs it)', /AFTER DELETE ON tester_reports/.test(sql) && /AFTER DELETE ON coach_reply_reports/.test(sql))
    check('...and schedules the nightly purge', /cron\.schedule\(\s*'report-issue-purge'/.test(sql) && /"kind":"purge_issues"/.test(sql))
    check('...and grants owners no new right', !/CREATE POLICY|GRANT /i.test(sql))
    const back = strip(readFileSync(join(ROOT, 'scripts/backfill-report-issues.ts'), 'utf8'))
    const dryAt = back.indexOf('if (!FILE) {'), fileAt = back.indexOf('await fileReportIssue(')
    check('the backfill prints and skips GitHub unless --file', dryAt > 0 && fileAt > dryAt && /console\.log\(`  would file:[^\n]*\n\s*continue\s*\n\s*\}/.test(back))
    check('...writes the issue number back only with --write-back', /\.\.\.\(WRITE_BACK \? \{\s*writeIssueNumber/.test(back) && (back.match(/method: 'PATCH'/g) ?? []).length === 1)
    check('...never caches a name it could not read', /if \(!r \|\| !r\.ok\) return null/.test(back) && back.indexOf('return null') < back.indexOf('names.set(id, got)'))
    check('...oldest first', /order=created_at\.asc/.test(back) && /localeCompare/.test(back))
    const issueSrc = strip(readFileSync(join(ROOT, 'supabase/functions/_shared/report-issue.ts'), 'utf8'))
    check('the area and reason words come from the email\'s one table, never a copy', /import \{ AREA_WORDS, REASON_WORDS \} from '\.\/report-email\.ts'/.test(issueSrc) && !/const (AREA|REASON)_WORDS/.test(issueSrc))
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts
    check('registered: test:report-issue and backfill:report-issues', !!pkg['test:report-issue'] && !!pkg['backfill:report-issues'])

    // THE APP'S HALF: the picture leaves out what the issue promises it does, and a private tap says so.
    const el = (tag: string, attrs: Record<string, string> = {}, type = '') => ({ tagName: tag, type, hasAttribute: (a: string) => a in attrs, getAttribute: (a: string) => attrs[a] ?? null }) as unknown as Element
    check('the picture paints over passwords, email boxes, data-no-log, the message box and private Profile sheets',
      isPrivateForShot(el('INPUT', {}, 'password')) && isPrivateForShot(el('INPUT', {}, 'email')) && isPrivateForShot(el('INPUT', { autocomplete: 'email' }, 'text'))
      && isPrivateForShot(el('DIV', { 'data-no-log': '' })) && isPrivateForShot(el('TEXTAREA', { 'data-tester-shot-mask': '' })) && isPrivateForShot(el('DIV', { 'data-tester-private': '' })))
    check('...and keeps everything else', !isPrivateForShot(el('INPUT', {}, 'number')) && !isPrivateForShot(el('DIV')) && !isPrivateForShot(el('BUTTON')))
    const shot = strip(readFileSync(join(ROOT, 'src/components/TesterReport.tsx'), 'utf8'))
    check('...the capture paints over every box it picks (verify:tester-shot-mask reads the real pixels), and takes no picture while the account sheet is open',
      /\.filter\(el => isPrivateForShot\(el\)/.test(shot) && /\.then\(raw => paintOver\(raw, boxes,/.test(shot) && /if \(pictureForbidden\(\)\) return null/.test(shot))
    const profile = strip(readFileSync(join(ROOT, 'src/components/ProfileScreen.tsx'), 'utf8'))
    const privateSheets = profile.match(/const PRIVATE_SHEETS = new Set<string>\(\[([^\]]*)\]\)/)?.[1] ?? ''
    check('Profile marks its body, goal, health, allergy, memory and account sheets private', ['body', 'goal', 'remembers', 'account'].every(s => privateSheets.includes(`'${s}'`)) && privateSheets.includes('...HEALTH_SHEETS') && ['injuries', 'healthCheck', 'trainingNow', 'allergies'].every(s => (profile.match(/const HEALTH_SHEETS = new Set<string>\(\[([^\]]*)\]\)/)?.[1] ?? '').includes(`'${s}'`))
      && /data-tester-private=\{PRIVATE_SHEETS\.has\(sheet\)/.test(profile) && /data-tester-no-picture=\{sheet === 'account'/.test(profile) && /data-profile-stats data-tester-private/.test(profile))
    const chat = readFileSync(join(ROOT, 'src/components/ChatAssistant.tsx'), 'utf8')
    check('the chat\'s message box is left out of the picture', /ref=\{composerRef\}\s*data-tester-shot-mask/.test(chat))
    const log = strip(readFileSync(join(ROOT, 'src/lib/tester-log.ts'), 'utf8'))
    check('a tap on a private control is recorded as private', /private: el\.closest\('\[data-tester-private\]'\) \? true : undefined/.test(log))
  }

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} FAILED`); process.exit(1) }
  console.log('Every report becomes one GitHub issue, with its picture, nothing personal, never at the cost of the report, and it goes when the report goes.')
}
main()
