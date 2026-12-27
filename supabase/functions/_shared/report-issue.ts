// ---------------------------------------------------------------------------
// EVERY TESTER REPORT ALSO BECOMES A GITHUB ISSUE (his ruling 11 Dec 2026, "Auto to GitHub"), AND THE ISSUE GOES WHEN
// THE REPORT GOES (his ruling 11 Dec 2026, "Same rules").
//
// The reports were saved and emailed to an inbox no build session can read, so none had reached the people fixing
// them. Now report-email, after its email step, files one issue per report in the app's own private repository, with
// the screenshot, so every session sees new reports. Four kinds come through: the bug button, "Report a problem" on an
// exercise, the meal flag (all three are tester_reports rows, told apart by area and item) and a reported coach reply
// (coach_reply_reports).
//
// The rules, all here, with no Deno and no network of its own, so test:report-issue drives it with fakes that RECORD
// what they were asked:
//   - SKIPPED, SILENTLY, without GITHUB_REPORTS_TOKEN and GITHUB_REPORTS_REPO, the way the email works without its key;
//   - NEVER FILED TWICE: the report's row carries the issue number (github_issue, migration 20261211120000), and a
//     marker file per report on the media branch is claimed BEFORE the issue is made (GitHub refuses to create a file
//     that exists), so a re-run, a backfill or a missing column cannot make a second issue. A claim is given back on
//     every failure; one left behind by a crash (no issue number, over ten minutes old) can be taken again, after a
//     look for an issue already carrying the report's id;
//   - NEVER COSTS A REPORT: nothing here throws, and the report was saved before the database ever called the function;
//   - NOTHING PERSONAL IN AN ISSUE: no account id (a short hash instead), no email address, no record id (each becomes
//     "<id>"), never what was typed into a box (the field and how long only), no tap on a private Profile control by
//     name, no error payload past its first sentence, and the person's own name taken out everywhere. If the name
//     cannot be read, the issue waits (a later run files it) rather than going out with the name possibly in it;
//   - THE SAME LIFETIME AS THE REPORT: deleting a report (with the account, or at a year old) queues its issue, and
//     purgeReportIssues deletes the issue and takes the screenshot out of the media branch, rebuilt without it.
// The screenshot: an issue cannot take an image by API, so it is committed to the branch "tester-reports-media" (an
// orphan branch, created on first use, holding only report files, never merged) as media/<report id>.<ext>, and the
// issue embeds it.
// ---------------------------------------------------------------------------
import { AREA_WORDS, REASON_WORDS } from './report-email.ts'

export const MEDIA_BRANCH = 'tester-reports-media'
export const BASE_LABEL = 'tester-report'
/** A claim with no issue number older than this was left by a run that died; it may be taken again. */
export const STALE_CLAIM_MS = 10 * 60 * 1000

export type ReportKind = 'tester_report' | 'coach_reply'

/** A row of tester_reports or coach_reply_reports, as the database posts it (to_jsonb(NEW)). */
export interface AnyReportRow {
  id?: string
  profile_id?: string
  user_id?: string
  area?: string
  item_label?: string | null
  note?: string | null
  screen?: string | null
  screenshot?: string | null
  recent_events?: { at?: string; kind?: string; screen?: string | null; detail?: Record<string, unknown> }[] | null
  device?: string | null
  app_version?: string | null
  reply_text?: string
  reason?: string
  chat_message_id?: string | null
  created_at?: string
  github_issue?: number | null
}

/** Which of the four buttons the report came from. The meal flag and the exercise ⋮ pass an item; the bug button does not. */
export function reportSource(kind: ReportKind, r: AnyReportRow): { label: string; words: string } {
  if (kind === 'coach_reply') return { label: 'report:coach-reply', words: 'Coach reply' }
  if (r.item_label && r.area === 'meals') return { label: 'report:meal', words: 'Meal' }
  if (r.item_label && r.area === 'exercise') return { label: 'report:exercise', words: 'Exercise' }
  return { label: 'report:bug', words: 'Bug' }
}

const EMAIL_ANYWHERE = /[^\s@<>()"'`,;:]+@[^\s@<>()"'`,;:]+\.[A-Za-z]{2,}/g
const UUID_ANYWHERE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi

/** Takes out what must never reach an issue: email addresses, record ids, and the person's own name as a whole word. */
export function scrub(text: string, names: string[] = []): string {
  let out = text.replace(EMAIL_ANYWHERE, '[email removed]').replace(UUID_ANYWHERE, '<id>')
  for (const raw of names) {
    for (const word of raw.split(/\s+/)) {
      const w = word.replace(/[^\p{L}\p{N}'-]/gu, '')
      if (w.length < 2) continue
      out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu'), '[name]')
    }
  }
  return out
}

/** Text a tester wrote, made inert in markdown: no code fence, no HTML, no @mention that pings someone. */
export function escapeMarkdown(text: string): string {
  return text.replace(/`/g, '\\`').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/@/g, '@\u200b')
}

/** A tap label from a health, weight, injury or pregnancy control, for events recorded before the private marker. */
const PRIVATE_TAP = /pregnan|due date|midwife|injur|health|condition|blood pressure|diabet|asthma|heart|allerg|chest|tightness|dizz|faint|breath|\bgps?\b|training right now|not at the moment|(?:once or twice|three times or more)|weigh|\bkg\b|\blbs?\b|height|body ?fat|period|cycle|medic/i

/** An error's first sentence, with any JSON payload left behind. */
export function errorGist(message: string): string {
  const noJson = message.split(/\s*[{[]/)[0]
  const first = noJson.match(/^.*?[.!?](?=\s|$)/)
  return (first ? first[0] : noJson).trim().slice(0, 200)
}

/** One recorded event as one line. A typed value is NEVER shown: the field and its length only. */
export function issueEventLine(e: { at?: string; kind?: string; screen?: string | null; detail?: Record<string, unknown> }): string {
  const d = e.detail ?? {}
  const t = e.at ? e.at.slice(11, 19) : '--:--:--'
  const where = e.screen ? ` [${e.screen}]` : ''
  const what = (() => {
    switch (e.kind) {
      case 'tap': {
        const label = String(d.label ?? d.testid ?? '?')
        return d.private === true || PRIVATE_TAP.test(label) ? 'tapped a Profile control' : `tapped "${label}"`
      }
      case 'typed': return `typed ${String(d.value ?? '').length} characters into ${PRIVATE_TAP.test(String(d.field ?? '')) ? 'a Profile box' : String(d.field ?? 'a box')}`
      case 'screen': return 'opened the screen'
      case 'failed_save': return `saw "${errorGist(String(d.message ?? ''))}"`
      case 'network_error': return `request failed: ${String(d.path ?? '')} (${String(d.status ?? 'no answer')})`
      case 'error': case 'console_error': return `error: ${errorGist(String(d.message ?? ''))}${d.where ? ` at ${String(d.where)}` : ''}`
      case 'report': return 'sent a report'
      case 'start': return 'opened the app'
      default: return String(e.kind ?? 'something')
    }
  })()
  return `${t}${where} ${what}`.slice(0, 300)
}

/** The time in the UK, as Ashley reads it. */
export function ukTime(iso?: string): string {
  if (!iso) return 'unknown'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return 'unknown'
  return d.toLocaleString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })
}

const SHOT = /^data:image\/(jpeg|png);base64,/

export function screenshotOf(r: AnyReportRow): { ext: 'jpg' | 'png'; base64: string } | null {
  const m = (r.screenshot ?? '').match(SHOT)
  if (!m) return null
  const base64 = (r.screenshot ?? '').replace(SHOT, '')
  return base64 ? { ext: m[1] === 'png' ? 'png' : 'jpg', base64 } : null
}

const oneLine = (s: string, n: number) => s.replace(/\s+/g, ' ').trim().slice(0, n)
const marker = (id: string) => `<!-- report-id: ${id} -->`

/** The issue for one report, or null when the row is not a report this knows how to describe. */
export function buildIssue(
  kind: ReportKind,
  r: AnyReportRow,
  opts: { accountHash: string; names?: string[]; imageUrl?: string | null; imagePath?: string | null },
): { title: string; body: string; labels: string[] } | null {
  if (!r.id) return null
  const names = opts.names ?? []
  const clean = (s: string) => escapeMarkdown(scrub(s, names))
  const src = reportSource(kind, r)
  const labels = [BASE_LABEL, src.label]
  if (kind === 'coach_reply') {
    const reason = r.reason && REASON_WORDS[r.reason]
    const reply = (r.reply_text ?? '').trim()
    if (!reason || !reply) return null
    const note = (r.note ?? '').trim()
    if (r.reason === 'unsafe') labels.push('report:unsafe')
    const title = `${r.reason === 'unsafe' ? '⚠️ ' : ''}Coach reply · ${reason}${note ? ` · ${oneLine(scrub(note, names), 60)}` : ''}`
    const body = [
      `**Coach reply reported:** ${reason}`,
      ``,
      `**Their note:** ${note ? clean(note) : '(none)'}`,
      ``,
      `**The reply, word for word:**`,
      ...clean(reply).split('\n').map(l => `> ${l}`),
      ``,
      `| | |`,
      `|---|---|`,
      `| When (UK) | ${ukTime(r.created_at)} |`,
      `| Account | \`${opts.accountHash}\` (a hash, not the id) |`,
      `| Report row | \`coach_reply_reports.id = ${r.id}\` |`,
      ``,
      marker(r.id),
    ].join('\n')
    return { title: title.slice(0, 200), body, labels }
  }
  const area = r.area && AREA_WORDS[r.area]
  const note = (r.note ?? '').trim()
  if (!area || !note) return null
  const item = r.item_label ? clean(r.item_label) : ''
  const screen = r.screen ? clean(r.screen) : 'unknown screen'
  const title = `${src.words} · ${screen}${item ? ` (${oneLine(item, 40)})` : ''} · ${oneLine(scrub(note, names), 70)}`
  // Inside a code fence nothing is escaped, so a backtick in a line is turned into a quote mark instead.
  const events = (r.recent_events ?? []).slice(-20).map(e => scrub(issueEventLine(e), names).replace(/`/g, "'"))
  const body = [
    `**What they said:**`,
    ...clean(note).split('\n').map(l => `> ${l}`),
    ``,
    `| | |`,
    `|---|---|`,
    `| From | ${src.words === 'Bug' ? 'The bug button' : src.words === 'Meal' ? 'The meal flag' : '"Report a problem" on an exercise'} |`,
    `| About | ${area}${item ? `, ${item}` : ''} |`,
    `| Screen | ${screen} |`,
    `| App version | ${r.app_version ? clean(r.app_version) : 'unknown'} |`,
    `| When (UK) | ${ukTime(r.created_at)} |`,
    `| Device | ${clean(r.device || 'unknown')} |`,
    `| Account | \`${opts.accountHash}\` (a hash, not the id) |`,
    `| Report row | \`tester_reports.id = ${r.id}\` |`,
    ``,
    `**Picture of the screen:**`,
    opts.imageUrl ? `![screen](${opts.imageUrl})` : (screenshotOf(r) ? '(could not be stored)' : '(not included)'),
    ...(opts.imagePath ? [``, `Stored at \`${opts.imagePath}\` on branch \`${MEDIA_BRANCH}\`.`] : []),
    ``,
    `**What they did just before** (oldest first; typed words are never copied here, and the picture leaves out boxes`,
    `and private Profile screens):`,
    '```',
    ...(events.length ? events : ['(nothing recorded)']),
    '```',
    ``,
    marker(r.id),
  ].join('\n')
  return { title: title.slice(0, 200), body, labels }
}

// ---------------------------------------------------------------------------
// Filing it. The GitHub and database calls are passed in, so the gate can record every one.
// ---------------------------------------------------------------------------

export interface GitHubResponse { ok: boolean; status: number; json?: unknown }
export interface ReportIssueDeps {
  token: string
  repo: string
  /** One GitHub REST call: method, path under api.github.com (or "/graphql"), optional JSON body. */
  github: (method: string, path: string, body?: unknown) => Promise<GitHubResponse>
  /** The row's issue number as the database holds it now; null when none; undefined when it could not be read. */
  readIssueNumber?: (table: string, id: string) => Promise<number | null | undefined>
  /** Writes the issue number back; false when it could not (the column not there yet, or the write refused). */
  writeIssueNumber?: (table: string, id: string, issue: number) => Promise<boolean>
  /** The person's name(s), to take out of what they wrote. [] when they gave none; null when it could NOT be read. */
  readNames?: (profileId: string) => Promise<string[] | null>
  hash: (text: string) => Promise<string>
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

export type IssueResult =
  | { result: 'skipped'; why: string }
  | { result: 'already filed'; issue: number | null }
  | { result: 'filed'; issue: number; recorded: boolean; why?: string }
  | { result: 'failed'; why: string }

const b64 = (s: string) => {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
}
const unb64 = (s: string) => {
  const bin = atob(s.replace(/\s/g, ''))
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))
}

/** The contents API's answer to "create" when the file is already there: 422 saying no sha was given. Nothing else. */
export function isExists(res: GitHubResponse): boolean {
  const message = String((res.json as { message?: string } | undefined)?.message ?? '')
  return res.status === 422 && /\bsha\b/i.test(message)
}

/** A write to the media branch, tried again on 409 (two commits racing on the branch), a few times with backoff. */
async function contentsWrite(d: ReportIssueDeps, method: 'PUT' | 'DELETE', path: string, body: unknown): Promise<GitHubResponse> {
  const sleep = d.sleep ?? (ms => new Promise(r => setTimeout(r, ms)))
  let res: GitHubResponse = { ok: false, status: 0 }
  for (let attempt = 0; attempt < 4; attempt++) {
    res = await d.github(method, `/repos/${d.repo}/contents/${path}`, body)
    if (res.status !== 409) return res
    await sleep(400 * 2 ** attempt)
  }
  return res
}

/** The media branch, created as an orphan (no history of the app) on first use. */
async function ensureMediaBranch(deps: ReportIssueDeps): Promise<boolean> {
  const head = await deps.github('GET', `/repos/${deps.repo}/git/ref/heads/${MEDIA_BRANCH}`)
  if (head.ok) return true
  if (head.status !== 404) return false
  const tree = await deps.github('POST', `/repos/${deps.repo}/git/trees`, {
    tree: [{ path: 'README.md', mode: '100644', type: 'blob', content: 'Screenshots and markers for tester reports, filed as issues by the report-email function. Never merged.\n' }],
  })
  const treeSha = (tree.json as { sha?: string } | undefined)?.sha
  if (!tree.ok || !treeSha) return false
  const commit = await deps.github('POST', `/repos/${deps.repo}/git/commits`, { message: 'Start the tester report media branch', tree: treeSha, parents: [] })
  const commitSha = (commit.json as { sha?: string } | undefined)?.sha
  if (!commit.ok || !commitSha) return false
  const ref = await deps.github('POST', `/repos/${deps.repo}/git/refs`, { ref: `refs/heads/${MEDIA_BRANCH}`, sha: commitSha })
  return ref.ok || ref.status === 422 // 422: another call made it first
}

/** An issue already carrying this report's id, among the newest tester reports (a 5xx can hide a made issue). */
export async function findIssueForReport(d: ReportIssueDeps, id: string): Promise<number | null> {
  const res = await d.github('GET', `/repos/${d.repo}/issues?labels=${BASE_LABEL}&state=all&sort=created&direction=desc&per_page=100`)
  if (!res.ok || !Array.isArray(res.json)) return null
  const hit = (res.json as { number?: number; body?: string | null }[]).find(i => (i.body ?? '').includes(marker(id)))
  return hit?.number ?? null
}

/** Files one report as one issue, at most once. Never throws. */
export async function fileReportIssue(kind: ReportKind, row: AnyReportRow, deps: Partial<ReportIssueDeps>): Promise<IssueResult> {
  if (!deps.token || !deps.repo || !deps.github || !deps.hash) return { result: 'skipped', why: 'not set up' }
  const d = deps as ReportIssueDeps
  const now = d.now ?? Date.now
  const markerPath = row?.id ? `filed/${row.id}.json` : ''
  let claimSha: string | null = null
  let filed = false
  const release = async () => {
    if (!claimSha || filed) return
    const sha = claimSha
    claimSha = null
    await contentsWrite(d, 'DELETE', markerPath, { message: `Release report ${row.id}`, branch: MEDIA_BRANCH, sha }).catch(() => null)
  }
  try {
    if (!row?.id) return { result: 'skipped', why: 'not a report' }
    const table = kind === 'coach_reply' ? 'coach_reply_reports' : 'tester_reports'
    if (row.github_issue) return { result: 'already filed', issue: row.github_issue }
    const held = d.readIssueNumber ? await d.readIssueNumber(table, row.id) : undefined
    if (held) return { result: 'already filed', issue: held }
    const owner = (kind === 'coach_reply' ? row.user_id : row.profile_id) ?? ''
    // THE NAME MUST BE KNOWN BEFORE ANYTHING GOES OUT: a failed read is "wait", never "no name".
    let names: string[] = []
    if (owner && d.readNames) {
      const got = await d.readNames(owner).catch(() => null)
      if (got == null) return { result: 'skipped', why: 'names unavailable' }
      names = got
    }
    const accountHash = owner ? (await d.hash(owner)).slice(0, 10) : 'unknown'
    // Is it a report at all? Checked before anything is written to GitHub.
    if (!buildIssue(kind, row, { accountHash, names })) return { result: 'skipped', why: 'not a report' }

    if (!(await ensureMediaBranch(d))) return { result: 'failed', why: 'could not reach the media branch' }

    // THE CLAIM: a marker file GitHub will not create twice. A second run stops here.
    const markerBody = (issue: number | null) => b64(JSON.stringify({ report: row.id, table, issue, at: new Date(now()).toISOString() }))
    const claim = await contentsWrite(d, 'PUT', markerPath, { message: `Claim report ${row.id}`, branch: MEDIA_BRANCH, content: markerBody(null) })
    if (claim.ok) {
      claimSha = (claim.json as { content?: { sha?: string } } | undefined)?.content?.sha ?? null
    } else {
      if (!isExists(claim)) return { result: 'failed', why: `GitHub said ${claim.status} to the claim` }
      // Already claimed. Read what the marker holds.
      const got = await d.github('GET', `/repos/${d.repo}/contents/${markerPath}?ref=${MEDIA_BRANCH}`)
      const json = (got.json ?? {}) as { content?: string; sha?: string }
      let held: { issue?: number | null; at?: string } = {}
      try { held = JSON.parse(unb64(String(json.content ?? ''))) } catch { held = {} }
      let issue = held.issue ?? null
      if (!issue) {
        const age = held.at ? now() - new Date(held.at).getTime() : Infinity
        if (!(age > STALE_CLAIM_MS)) return { result: 'skipped', why: 'being filed by another run' }
        // A claim left by a run that died. The issue may exist all the same (the run died after making it).
        issue = await findIssueForReport(d, row.id)
        if (!issue) {
          const retake = await contentsWrite(d, 'PUT', markerPath, { message: `Reclaim report ${row.id}`, branch: MEDIA_BRANCH, sha: json.sha, content: markerBody(null) })
          if (!retake.ok) return { result: 'failed', why: `GitHub said ${retake.status} to the reclaim` }
          claimSha = (retake.json as { content?: { sha?: string } } | undefined)?.content?.sha ?? null
        } else if (json.sha) {
          await contentsWrite(d, 'PUT', markerPath, { message: `Report ${row.id} is issue #${issue}`, branch: MEDIA_BRANCH, sha: json.sha, content: markerBody(issue) })
        }
      }
      if (issue) {
        if (d.writeIssueNumber) await d.writeIssueNumber(table, row.id, issue).catch(() => false)
        return { result: 'already filed', issue }
      }
    }

    let imageUrl: string | null = null
    let imagePath: string | null = null
    const shot = kind === 'tester_report' ? screenshotOf(row) : null
    if (shot) {
      const path = `media/${row.id}.${shot.ext}`
      const put = await contentsWrite(d, 'PUT', path, { message: `Screenshot for report ${row.id}`, branch: MEDIA_BRANCH, content: shot.base64 })
      if (put.ok || isExists(put)) {
        imagePath = path
        imageUrl = `https://github.com/${d.repo}/blob/${MEDIA_BRANCH}/${path}?raw=true`
      }
    }

    const issue = buildIssue(kind, row, { accountHash, names, imageUrl, imagePath })!
    let made: GitHubResponse
    try { made = await d.github('POST', `/repos/${d.repo}/issues`, issue) } catch { made = { ok: false, status: 0 } }
    let number = made.ok ? (made.json as { number?: number } | undefined)?.number : undefined
    // A 5xx (or no answer) can come back after GitHub made the issue: look before calling it failed.
    if (!number && (made.status >= 500 || made.status === 0)) number = (await findIssueForReport(d, row.id)) ?? undefined
    if (!number) return { result: 'failed', why: `GitHub said ${made.status} to the issue` }
    filed = true
    if (claimSha) {
      await contentsWrite(d, 'PUT', markerPath, { message: `Report ${row.id} is issue #${number}`, branch: MEDIA_BRANCH, sha: claimSha, content: markerBody(number) })
    }
    const recorded = d.writeIssueNumber ? await d.writeIssueNumber(table, row.id, number).catch(() => false) : false
    return recorded ? { result: 'filed', issue: number, recorded } : { result: 'filed', issue: number, recorded, why: 'number not written to the row' }
  } catch (e) {
    return { result: 'failed', why: e instanceof Error ? e.message.slice(0, 120) : 'unknown' }
  } finally {
    // Every way out that did not file gives the claim back, so a later run (or the backfill) can try again.
    await release()
  }
}

// ---------------------------------------------------------------------------
// THE SAME LIFETIME AS THE REPORT (his ruling 11 Dec 2026, "Same rules"). A report deleted (its account deleted, or a
// tester report a year old) leaves a row in report_issue_deletions (the database's trigger, migration 20261211120000).
// Each one: the issue is deleted (GraphQL deleteIssue), and the media branch is rebuilt as ONE fresh orphan commit
// without the report's picture and marker, then the branch is moved to it, so no commit on the branch still holds the
// picture. GitHub may keep the unreferenced objects a while before collecting them; nothing points to them.
// ---------------------------------------------------------------------------

export interface DeletionRow { id: string | number; report_id: string; report_table?: string; issue_number?: number | null }
export type PurgeOutcome = { id: string | number; done: boolean; result: string }

async function markerIssue(d: ReportIssueDeps, reportId: string): Promise<number | null> {
  const got = await d.github('GET', `/repos/${d.repo}/contents/filed/${reportId}.json?ref=${MEDIA_BRANCH}`)
  if (!got.ok) return null
  try { return JSON.parse(unb64(String((got.json as { content?: string })?.content ?? ''))).issue ?? null } catch { return null }
}

async function deleteIssue(d: ReportIssueDeps, number: number): Promise<{ done: boolean; result: string }> {
  const got = await d.github('GET', `/repos/${d.repo}/issues/${number}`)
  if (got.status === 404 || got.status === 410) return { done: true, result: `issue #${number} already gone` }
  const nodeId = (got.json as { node_id?: string } | undefined)?.node_id
  if (!got.ok || !nodeId) return { done: false, result: `could not read issue #${number} (${got.status})` }
  const del = await d.github('POST', '/graphql', {
    query: 'mutation($id: ID!) { deleteIssue(input: { issueId: $id }) { clientMutationId } }',
    variables: { id: nodeId },
  })
  const errors = (del.json as { errors?: unknown[] } | undefined)?.errors
  if (del.ok && !(errors && errors.length)) return { done: true, result: `issue #${number} deleted` }
  // Deleting needs the owner's admin right, which the token deliberately does not have. Refused: the title, the body
  // and every label but tester-report are replaced and the issue closed, so nothing of the report survives on it, and
  // it stays queued (the log says so).
  await d.github('PATCH', `/repos/${d.repo}/issues/${number}`, { title: 'Deleted report', body: 'This report was deleted with its account or at a year old.', labels: [BASE_LABEL], state: 'closed' })
  return { done: false, result: `issue #${number} closed and blanked; deleting it was refused (${del.status})` }
}

/** Rebuilds the media branch without the given reports' files, as one orphan commit. Returns how many files went. */
export async function purgeMediaFiles(d: ReportIssueDeps, reportIds: string[]): Promise<{ ok: boolean; removed: number }> {
  if (!reportIds.length) return { ok: true, removed: 0 }
  const gone = (path: string) => reportIds.some(id => path === `filed/${id}.json` || path.startsWith(`media/${id}.`))
  for (let attempt = 0; attempt < 3; attempt++) {
    const ref = await d.github('GET', `/repos/${d.repo}/git/ref/heads/${MEDIA_BRANCH}`)
    if (ref.status === 404) return { ok: true, removed: 0 }
    const headSha = (ref.json as { object?: { sha?: string } } | undefined)?.object?.sha
    if (!ref.ok || !headSha) return { ok: false, removed: 0 }
    const commit = await d.github('GET', `/repos/${d.repo}/git/commits/${headSha}`)
    const treeSha = (commit.json as { tree?: { sha?: string } } | undefined)?.tree?.sha
    if (!commit.ok || !treeSha) return { ok: false, removed: 0 }
    const tree = await d.github('GET', `/repos/${d.repo}/git/trees/${treeSha}?recursive=1`)
    const entries = ((tree.json as { tree?: { path: string; mode: string; type: string; sha: string }[] } | undefined)?.tree ?? []).filter(e => e.type === 'blob')
    if (!tree.ok) return { ok: false, removed: 0 }
    const keep = entries.filter(e => !gone(e.path))
    const removed = entries.length - keep.length
    if (removed === 0) return { ok: true, removed: 0 }
    const newTree = await d.github('POST', `/repos/${d.repo}/git/trees`, { tree: keep.map(e => ({ path: e.path, mode: e.mode, type: 'blob', sha: e.sha })) })
    const newTreeSha = (newTree.json as { sha?: string } | undefined)?.sha
    if (!newTree.ok || !newTreeSha) return { ok: false, removed: 0 }
    const newCommit = await d.github('POST', `/repos/${d.repo}/git/commits`, { message: 'Tester report media, deleted reports taken out', tree: newTreeSha, parents: [] })
    const newSha = (newCommit.json as { sha?: string } | undefined)?.sha
    if (!newCommit.ok || !newSha) return { ok: false, removed: 0 }
    // A report filed while this was being built would be lost by the force move: look again first, and start over.
    const again = await d.github('GET', `/repos/${d.repo}/git/ref/heads/${MEDIA_BRANCH}`)
    if ((again.json as { object?: { sha?: string } } | undefined)?.object?.sha !== headSha) continue
    const moved = await d.github('PATCH', `/repos/${d.repo}/git/refs/heads/${MEDIA_BRANCH}`, { sha: newSha, force: true })
    return { ok: moved.ok, removed: moved.ok ? removed : 0 }
  }
  return { ok: false, removed: 0 }
}

/** Deletes the issue and the picture of every queued report. Never throws. */
export async function purgeReportIssues(rows: DeletionRow[], deps: Partial<ReportIssueDeps>): Promise<{ outcomes: PurgeOutcome[]; media: string }> {
  if (!deps.token || !deps.repo || !deps.github) return { outcomes: [], media: 'not set up' }
  const d = deps as ReportIssueDeps
  const outcomes: PurgeOutcome[] = []
  for (const row of rows) {
    try {
      const number = row.issue_number ?? (await markerIssue(d, row.report_id))
      if (!number) { outcomes.push({ id: row.id, done: true, result: 'no issue was filed' }); continue }
      const r = await deleteIssue(d, number)
      outcomes.push({ id: row.id, ...r })
    } catch (e) {
      outcomes.push({ id: row.id, done: false, result: e instanceof Error ? e.message.slice(0, 120) : 'failed' })
    }
  }
  let media = 'nothing to take out'
  try {
    const m = await purgeMediaFiles(d, rows.map(r => r.report_id))
    if (!m.ok) {
      media = 'the media branch could not be rebuilt'
      // The picture is still there: nothing counts as done, so the next run tries again.
      for (const o of outcomes) o.done = false
    } else if (m.removed) media = `${m.removed} file${m.removed === 1 ? '' : 's'} taken out of the media branch`
  } catch {
    media = 'the media branch could not be rebuilt'
    for (const o of outcomes) o.done = false
  }
  return { outcomes, media }
}

/** A short, stable hash of an account id (SHA-256, hex). Works in Deno and Node. */
export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}
