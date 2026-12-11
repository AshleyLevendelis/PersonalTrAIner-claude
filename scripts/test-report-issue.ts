// ---------------------------------------------------------------------------
// test:report-issue — every tester report also becomes a GitHub issue (his ruling 11 Dec 2026, "Auto to GitHub").
//
// Drives _shared/report-issue.ts and report-email's handler with a fake GitHub and a fake database that RECORD what
// they were asked, so the checks read the payloads, not what came back:
//   1. the issue: title, labels per button, the body's facts, the screenshot embedded from the media branch;
//   2. nothing personal: no account id, email address, name or typed value in anything sent to GitHub;
//   3. no secret, no step: zero GitHub calls;
//   4. never twice: a second run files nothing (the row's number, or the marker file when the column is missing);
//   5. a GitHub failure never fails the report, and gives its claim back;
//   6. the wiring: the function passes the step in, the migration adds the column, the backfill only prints by default.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join } from 'path'
import { fileReportIssue, buildIssue, sha256Hex, MEDIA_BRANCH, type AnyReportRow, type ReportIssueDeps } from '../supabase/functions/_shared/report-issue'
import { handleReportEmail } from '../supabase/functions/_shared/report-email'

const ROOT = join(import.meta.dirname ?? process.cwd(), '..')
let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}

// A FAKE GITHUB with real memory: branches, files (refusing to create one that exists, as the contents API does) and
// issues. Every call is recorded.
type Call = { method: string; path: string; body?: unknown }
function fakeGitHub(opts: { branch?: boolean; failIssue?: number; failAll?: boolean; throwOn?: string; failClaim?: number } = {}) {
  const calls: Call[] = []
  const files = new Map<string, { sha: string; content: string }>()
  const issues: { number: number; title: string; body: string; labels: string[] }[] = []
  let branch = opts.branch ?? true
  let shaN = 0
  const github: ReportIssueDeps['github'] = async (method, path, body) => {
    calls.push({ method, path, body })
    if (opts.throwOn && path.includes(opts.throwOn)) throw new Error('network down')
    if (opts.failAll) return { ok: false, status: 503 }
    const b = (body ?? {}) as Record<string, unknown>
    if (method === 'GET' && path.includes('/git/ref/heads/')) return branch ? { ok: true, status: 200, json: { object: { sha: 'x' } } } : { ok: false, status: 404 }
    if (method === 'POST' && path.endsWith('/git/trees')) return { ok: true, status: 201, json: { sha: 'tree1' } }
    if (method === 'POST' && path.endsWith('/git/commits')) return { ok: true, status: 201, json: { sha: 'commit1' } }
    if (method === 'POST' && path.endsWith('/git/refs')) { branch = true; return { ok: true, status: 201 } }
    const cm = path.match(/\/contents\/([^?]+)/)
    if (cm) {
      if (!branch) return { ok: false, status: 404 }
      const p = cm[1]
      if (method === 'GET') { const f = files.get(p); return f ? { ok: true, status: 200, json: { content: f.content, sha: f.sha } } : { ok: false, status: 404 } }
      if (method === 'DELETE') { files.delete(p); return { ok: true, status: 200 } }
      if (method === 'PUT') {
        if (opts.failClaim && p.startsWith('filed/')) return { ok: false, status: opts.failClaim }
        const f = files.get(p)
        if (f && b.sha !== f.sha) return { ok: false, status: 422 }
        const sha = `sha${++shaN}`
        files.set(p, { sha, content: String(b.content) })
        return { ok: true, status: f ? 200 : 201, json: { content: { sha } } }
      }
    }
    if (method === 'POST' && path.endsWith('/issues')) {
      if (opts.failIssue) return { ok: false, status: opts.failIssue }
      const number = issues.length + 101
      issues.push({ number, ...(b as { title: string; body: string; labels: string[] }) })
      return { ok: true, status: 201, json: { number } }
    }
    return { ok: false, status: 400 }
  }
  return { calls, files, issues, github }
}

// A FAKE DATABASE: the row's github_issue, or no column at all (before the migration).
function fakeDb(opts: { column?: boolean } = {}) {
  const column = opts.column ?? true
  const held = new Map<string, number>()
  const writes: { table: string; id: string; issue: number }[] = []
  const reads: { table: string; id: string }[] = []
  return {
    held, writes, reads,
    readIssueNumber: async (table: string, id: string) => { reads.push({ table, id }); return column ? (held.get(`${table}:${id}`) ?? null) : undefined },
    writeIssueNumber: async (table: string, id: string, issue: number) => { writes.push({ table, id, issue }); if (!column) return false; held.set(`${table}:${id}`, issue); return true },
  }
}

const PROFILE = '9f1c2e4a-1111-4222-8333-444455556666'
const SHOT = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=='
const bug: AnyReportRow = {
  id: 'rep-1', profile_id: PROFILE, area: 'exercise', item_label: null,
  note: 'Log set did nothing. Email me at sam.jones@example.com, Sam here',
  screen: 'exercise', screenshot: SHOT,
  recent_events: [
    { at: '2026-12-10T18:01:02Z', kind: 'screen', screen: 'exercise' },
    { at: '2026-12-10T18:01:05Z', kind: 'typed', screen: 'setup', detail: { field: 'What should I call you?', value: 'Sam' } },
    { at: '2026-12-10T18:01:09Z', kind: 'tap', screen: 'exercise', detail: { label: 'Log set 3' } },
    { at: '2026-12-10T18:01:10Z', kind: 'error', screen: 'exercise', detail: { message: 'TypeError: x is undefined' } },
  ],
  device: 'Pixel 8 · Android 15', app_version: 'index-abc123.js', created_at: '2026-12-10T18:01:11Z',
}
const meal: AnyReportRow = { id: 'rep-2', profile_id: PROFILE, area: 'meals', item_label: 'Chicken burrito bowl', note: 'Too much rice', screen: 'nutrition', created_at: '2026-12-10T12:00:00Z' }
const lift: AnyReportRow = { id: 'rep-3', profile_id: PROFILE, area: 'exercise', item_label: 'Lat Pulldown', note: 'Rest is 30s', screen: 'exercise', created_at: '2026-07-10T12:00:00Z' }
const reply: AnyReportRow = { id: 'rep-4', user_id: PROFILE, reason: 'unsafe', reply_text: 'Max out every set, Sam.', note: 'scary', created_at: '2026-12-10T09:00:00Z' }

const deps = (gh: ReturnType<typeof fakeGitHub>, db = fakeDb(), over: Partial<ReportIssueDeps> = {}): Partial<ReportIssueDeps> => ({
  token: 't0ken', repo: 'AshleyLevendelis/PersonalTrAIner-claude', github: gh.github, hash: sha256Hex,
  readIssueNumber: db.readIssueNumber, writeIssueNumber: db.writeIssueNumber, readNames: async () => ['Sam'], ...over,
})
const sentText = (gh: ReturnType<typeof fakeGitHub>) => JSON.stringify(gh.calls.map(c => c.body ?? null))

async function main() {
  const hash10 = (await sha256Hex(PROFILE)).slice(0, 10)

  console.log('\n1. One issue per report, saying what the report says')
  {
    const gh = fakeGitHub(); const db = fakeDb()
    const r = await fileReportIssue('tester_report', bug, deps(gh, db))
    const issue = gh.issues[0]
    check('filed, numbered, and the number written to the row', r.result === 'filed' && r.issue === 101 && db.writes[0]?.table === 'tester_reports' && db.writes[0]?.id === 'rep-1' && db.writes[0]?.issue === 101, { r, w: db.writes })
    check('exactly one issue was made', gh.issues.length === 1, gh.issues.length)
    check('the title is the kind, the screen and the first words of the note', /^Bug · exercise · Log set did nothing/.test(issue?.title ?? ''), issue?.title)
    check('labels: tester-report plus the kind', JSON.stringify(issue?.labels) === JSON.stringify(['tester-report', 'report:bug']), issue?.labels)
    check('the body has the note, screen, app version, device and the report row id', !!issue && issue.body.includes('Log set did nothing') && issue.body.includes('| Screen | exercise |')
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
    check('...a coach reply is quoted word for word (the name aside)', (gh2.issues[2]?.body ?? '').includes('> Max out every set, [name].'), gh2.issues[2]?.body)
    check('...a summer report reads BST', /10 Jul 2026, 13:00 BST/.test(gh2.issues[1]?.body ?? ''), gh2.issues[1]?.body.match(/When.*$/m)?.[0])
    check('a report with no screenshot says so and commits no picture', (gh2.issues[0]?.body ?? '').includes('(not included)') && !gh2.calls.some(c => c.path.includes('/contents/media/')))
  }

  console.log('\n2. Nothing personal reaches GitHub')
  {
    const gh = fakeGitHub()
    await fileReportIssue('tester_report', bug, deps(gh))
    await fileReportIssue('coach_reply', reply, deps(gh))
    const all = sentText(gh) + JSON.stringify(gh.calls.map(c => c.path))
    check('the account id never appears; a short hash of it does', !all.includes(PROFILE) && (gh.issues[0]?.body ?? '').includes(`\`${hash10}\``), hash10)
    check('no email address', !/sam\.jones@example\.com/.test(all) && (gh.issues[0]?.body ?? '').includes('[email removed]'))
    check('no name: taken out of the note, the reply and the log', !/\bSam\b/.test(all) && (gh.issues[0]?.body ?? '').includes('[name] here'), all.match(/.{20}Sam.{20}/)?.[0])
    check('a typed value is never copied: the field and its length only', (gh.issues[0]?.body ?? '').includes('typed 3 characters into What should I call you?'), gh.issues[0]?.body.match(/typed.*$/m)?.[0])
    check('the token is sent nowhere in a body or a path', !all.includes('t0ken'))
    const bare = buildIssue('tester_report', { ...bug, recent_events: [] }, { accountHash: 'h' })!
    check('...and the scrub runs without a name too (emails still go)', !bare.body.includes('@example.com'))
  }

  console.log('\n3. No token or no repository: skipped, silently, and GitHub is never called')
  {
    for (const [what, over] of [['token', { token: '' }], ['repository', { repo: '' }]] as const) {
      const gh = fakeGitHub(); const db = fakeDb()
      const r = await fileReportIssue('tester_report', bug, deps(gh, db, over))
      check(`no ${what}: skipped, zero GitHub calls, nothing written`, r.result === 'skipped' && gh.calls.length === 0 && db.writes.length === 0, { r, calls: gh.calls.length })
    }
    const gh = fakeGitHub()
    const r = await fileReportIssue('tester_report', { ...bug, note: '  ' }, deps(gh))
    check('a row that is not a report: skipped before GitHub is touched', r.result === 'skipped' && gh.calls.length === 0, { r, calls: gh.calls.length })
  }

  console.log('\n4. Never filed twice')
  {
    const gh = fakeGitHub(); const db = fakeDb()
    await fileReportIssue('tester_report', bug, deps(gh, db))
    const before = gh.calls.length
    const again = await fileReportIssue('tester_report', bug, deps(gh, db))
    check('a second run, the row holding the number: nothing filed, GitHub not called', again.result === 'already filed' && gh.issues.length === 1 && gh.calls.length === before, { again, calls: gh.calls.length - before })
    const preset = await fileReportIssue('tester_report', { ...bug, github_issue: 7 }, deps(fakeGitHub(), fakeDb()))
    check('a row arriving with a number: nothing filed', preset.result === 'already filed' && preset.issue === 7)

    // BEFORE THE MIGRATION: no column to read or write. The marker file is the only memory.
    const gh2 = fakeGitHub(); const noCol = fakeDb({ column: false })
    const first = await fileReportIssue('tester_report', bug, deps(gh2, noCol))
    const second = await fileReportIssue('tester_report', bug, deps(gh2, noCol))
    check('no column yet: the first files (and says the number was not recorded)', first.result === 'filed' && first.recorded === false, first)
    check('...and the second files nothing, finding the number in the marker', second.result === 'already filed' && second.issue === 101 && gh2.issues.length === 1, { second, issues: gh2.issues.length })
    const marker = gh2.files.get('filed/rep-1.json')
    check('...the marker holds the issue number', !!marker && JSON.parse(Buffer.from(marker.content, 'base64').toString()).issue === 101, marker)

    // A COLUMN THAT ARRIVES LATER is filled from the marker on the next run.
    const later = fakeDb()
    const third = await fileReportIssue('tester_report', bug, deps(gh2, later))
    check('a re-run once the column exists writes the marker\'s number onto the row', third.result === 'already filed' && later.writes[0]?.issue === 101 && gh2.issues.length === 1, { third, w: later.writes })
  }

  console.log('\n5. A GitHub failure never fails the report')
  {
    const gh = fakeGitHub({ failIssue: 500 }); const db = fakeDb()
    const r = await fileReportIssue('tester_report', bug, deps(gh, db))
    check('the issue refused: reported as failed, nothing written to the row', r.result === 'failed' && db.writes.length === 0, r)
    check('...and the claim is given back, so a later run can file it', !gh.files.has('filed/rep-1.json') && gh.calls.some(c => c.method === 'DELETE'), [...gh.files.keys()])
    const retry = await fileReportIssue('tester_report', bug, deps(gh, db))
    check('...a retry gets past the claim to the issue again (not mistaken for "already filed")', retry.result === 'failed' && /to the issue/.test(retry.why ?? '') && gh.calls.filter(c => c.method === 'POST' && c.path.endsWith('/issues')).length === 2, retry)
    const gc = fakeGitHub({ failClaim: 500 })
    const claimDown = await fileReportIssue('tester_report', bug, deps(gc))
    check('a claim GitHub refuses (not "exists"): failed, never read as "already filed", no issue made', claimDown.result === 'failed' && gc.issues.length === 0, claimDown)
    let thrown: { result: string } | string
    try { thrown = await fileReportIssue('tester_report', bug, deps(fakeGitHub({ throwOn: '/issues' }))) } catch { thrown = 'it threw' }
    check('a network error: failed, never thrown', typeof thrown === 'object' && thrown.result === 'failed', thrown)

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
    const gh3 = fakeGitHub()
    const order: string[] = []
    await handleReportEmail('s', { kind: 'tester_report', record: bug }, {
      ...emailDeps, send: async () => { order.push('email'); return { ok: true, status: 200 } },
      fileIssue: async (k, rec) => { order.push('issue'); return fileReportIssue(k, rec as AnyReportRow, deps(gh3)) },
    })
    check('the issue step runs AFTER the email', order.join(',') === 'email,issue', order)
    const gh4 = fakeGitHub()
    const noMail = await handleReportEmail('s', { record: reply }, { ...emailDeps, apiKey: '', fileIssue: (k, rec) => fileReportIssue(k, rec as AnyReportRow, deps(gh4)) })
    check('no email set up: the coach-reply report is still filed', noMail.status === 200 && gh4.issues.length === 1 && gh4.issues[0].labels.includes('report:coach-reply'), noMail)
    const gh5 = fakeGitHub()
    const refused = await handleReportEmail('wrong', { kind: 'tester_report', record: bug }, { ...emailDeps, fileIssue: (k, rec) => fileReportIssue(k, rec as AnyReportRow, deps(gh5)) })
    check('without the shared secret: refused, and GitHub never called', refused.status === 401 && gh5.calls.length === 0, refused)
    const digest = await handleReportEmail('s', { kind: 'digest' }, { ...emailDeps, apiKey: '', readEvents: async () => [], fileIssue: async () => ({ result: 'filed' }) })
    check('the daily summary still needs the email (it is not a report)', digest.status === 503, digest)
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

  console.log('\n7. The wiring')
  {
    const strip = (s: string) => s.replace(/\/\/.*$/gm, '').replace(/--.*$/gm, '')
    const index = strip(readFileSync(join(ROOT, 'supabase/functions/report-email/index.ts'), 'utf8'))
    check('report-email passes the issue step in', /fileIssue:\s*\(kind, record\)\s*=>\s*fileReportIssue\(/.test(index))
    check('...configured by the two function secrets, by name', /Deno\.env\.get\("GITHUB_REPORTS_TOKEN"\)/.test(index) && /Deno\.env\.get\("GITHUB_REPORTS_REPO"\)/.test(index))
    check('...its database reads name no column (select=*), so they work before the migration', /rest\/v1\/\$\{table\}\?select=\*&/.test(index) && /fitness_profiles\?select=\*&/.test(index)
      && !/rest\/v1\/(\$\{table\}|fitness_profiles|tester_reports|coach_reply_reports)\?select=(?!\*)/.test(index))
    check('...and it never logs the token', !/console\.log\([^)]*token/i.test(index))
    const sql = strip(readFileSync(join(ROOT, 'supabase/migrations/20261211120000_report_github_issue.sql'), 'utf8'))
    check('the migration adds a nullable github_issue to both report tables', /ALTER TABLE tester_reports ADD COLUMN IF NOT EXISTS github_issue integer NULL/.test(sql) && /ALTER TABLE coach_reply_reports ADD COLUMN IF NOT EXISTS github_issue integer NULL/.test(sql))
    check('...and grants owners no new right (no policy in it)', !/POLICY|GRANT/i.test(sql))
    const back = strip(readFileSync(join(ROOT, 'scripts/backfill-report-issues.ts'), 'utf8'))
    const dryAt = back.indexOf('if (!FILE) {'), fileAt = back.indexOf('await fileReportIssue(')
    check('the backfill prints and skips GitHub unless --file', dryAt > 0 && fileAt > dryAt && /if \(!FILE\) \{[\s\S]*?continue\s*\}/.test(back))
    check('...writes the issue number back only with --write-back', /\.\.\.\(WRITE_BACK \? \{\s*writeIssueNumber/.test(back) && (back.match(/method: 'PATCH'/g) ?? []).length === 1)
    check('...oldest first', /order=created_at\.asc/.test(back) && /localeCompare/.test(back))
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts
    check('registered: test:report-issue and backfill:report-issues', !!pkg['test:report-issue'] && !!pkg['backfill:report-issues'])
  }

  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} FAILED`); process.exit(1) }
  console.log('Every report becomes one GitHub issue, with its picture, nothing personal, and never at the cost of the report.')
}
main()
