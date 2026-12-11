// ---------------------------------------------------------------------------
// EVERY TESTER REPORT ALSO BECOMES A GITHUB ISSUE (his ruling 11 Dec 2026, "Auto to GitHub").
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
//     that exists), so a re-run, a backfill or a missing column cannot make a second issue;
//   - NEVER COSTS A REPORT: nothing here throws, and the report was saved before the database ever called the function;
//   - NOTHING PERSONAL IN AN ISSUE: no account id (a short hash instead), no email address, never what was typed into
//     a box (the field and how long only), and the person's own name taken out of their note and the log lines. The
//     repository is private; this is care, not the only lock.
// The screenshot: an issue cannot take an image by API, so it is committed to the branch "tester-reports-media" (an
// orphan branch, created on first use, holding only report files) as media/<report id>.<ext>, and the issue embeds it.
// ---------------------------------------------------------------------------

export const MEDIA_BRANCH = 'tester-reports-media'
export const BASE_LABEL = 'tester-report'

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

const AREA_WORDS: Record<string, string> = {
  chat: 'Coach chat', meals: 'Meals', exercise: 'Exercise', tools: 'Timers & tools',
  home: 'Home & progress', setup: 'Setup & profile', other: 'Something else',
}
const REASON_WORDS: Record<string, string> = {
  wrong: 'Wrong or misleading', unsafe: 'Unsafe advice', offensive: 'Offensive or inappropriate', other: 'Something else',
}

/** Which of the four buttons the report came from. The meal flag and the exercise ⋮ pass an item; the bug button does not. */
export function reportSource(kind: ReportKind, r: AnyReportRow): { label: string; words: string } {
  if (kind === 'coach_reply') return { label: 'report:coach-reply', words: 'Coach reply' }
  if (r.item_label && r.area === 'meals') return { label: 'report:meal', words: 'Meal' }
  if (r.item_label && r.area === 'exercise') return { label: 'report:exercise', words: 'Exercise' }
  return { label: 'report:bug', words: 'Bug' }
}

const EMAIL_ANYWHERE = /[^\s@<>()"'`,;:]+@[^\s@<>()"'`,;:]+\.[A-Za-z]{2,}/g

/** Takes out what must never reach an issue: email addresses, and the person's own name as a whole word. */
export function scrub(text: string, names: string[] = []): string {
  let out = text.replace(EMAIL_ANYWHERE, '[email removed]')
  for (const raw of names) {
    for (const word of raw.split(/\s+/)) {
      const w = word.replace(/[^\p{L}\p{N}'-]/gu, '')
      if (w.length < 2) continue
      out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu'), '[name]')
    }
  }
  return out
}

/** One recorded event as one line. A typed value is NEVER shown: the field and its length only. */
export function issueEventLine(e: { at?: string; kind?: string; screen?: string | null; detail?: Record<string, unknown> }): string {
  const d = e.detail ?? {}
  const t = e.at ? e.at.slice(11, 19) : '--:--:--'
  const where = e.screen ? ` [${e.screen}]` : ''
  const what = (() => {
    switch (e.kind) {
      case 'tap': return `tapped "${String(d.label ?? d.testid ?? '?')}"`
      case 'typed': return `typed ${String(d.value ?? '').length} characters into ${String(d.field ?? 'a box')}`
      case 'screen': return 'opened the screen'
      case 'failed_save': return `saw "${String(d.message ?? '')}"`
      case 'network_error': return `request failed: ${String(d.path ?? '')} (${String(d.status ?? 'no answer')})`
      case 'error': case 'console_error': return `error: ${String(d.message ?? '')}${d.where ? ` at ${String(d.where)}` : ''}`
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

/** The issue for one report, or null when the row is not a report this knows how to describe. */
export function buildIssue(
  kind: ReportKind,
  r: AnyReportRow,
  opts: { accountHash: string; names?: string[]; imageUrl?: string | null; imagePath?: string | null },
): { title: string; body: string; labels: string[] } | null {
  if (!r.id) return null
  const names = opts.names ?? []
  const src = reportSource(kind, r)
  const labels = [BASE_LABEL, src.label]
  if (kind === 'coach_reply') {
    const reason = r.reason && REASON_WORDS[r.reason]
    const reply = (r.reply_text ?? '').trim()
    if (!reason || !reply) return null
    const note = scrub((r.note ?? '').trim(), names)
    if (r.reason === 'unsafe') labels.push('report:unsafe')
    const title = `${r.reason === 'unsafe' ? '⚠️ ' : ''}Coach reply · ${reason}${note ? ` · ${oneLine(note, 60)}` : ''}`
    const body = [
      `**Coach reply reported:** ${reason}`,
      ``,
      `**Their note:** ${note || '(none)'}`,
      ``,
      `**The reply, word for word:**`,
      ...scrub(reply, names).split('\n').map(l => `> ${l}`),
      ``,
      `| | |`,
      `|---|---|`,
      `| When (UK) | ${ukTime(r.created_at)} |`,
      `| Account | \`${opts.accountHash}\` (a hash, not the id) |`,
      `| Report row | \`coach_reply_reports.id = ${r.id}\` |`,
      ``,
      `<!-- report-id: ${r.id} -->`,
    ].join('\n')
    return { title: title.slice(0, 200), body, labels }
  }
  const area = r.area && AREA_WORDS[r.area]
  const note = scrub((r.note ?? '').trim(), names)
  if (!area || !note) return null
  const item = r.item_label ? scrub(r.item_label, names) : ''
  const screen = r.screen || 'unknown screen'
  const title = `${src.words} · ${screen}${item ? ` (${oneLine(item, 40)})` : ''} · ${oneLine(note, 70)}`
  const events = (r.recent_events ?? []).slice(-20).map(e => scrub(issueEventLine(e), names))
  const body = [
    `**What they said:**`,
    ...note.split('\n').map(l => `> ${l}`),
    ``,
    `| | |`,
    `|---|---|`,
    `| From | ${src.words === 'Bug' ? 'The bug button' : src.words === 'Meal' ? 'The meal flag' : '"Report a problem" on an exercise'} |`,
    `| About | ${area}${item ? `, ${item}` : ''} |`,
    `| Screen | ${screen} |`,
    `| App version | ${r.app_version || 'unknown'} |`,
    `| When (UK) | ${ukTime(r.created_at)} |`,
    `| Device | ${scrub(r.device || 'unknown', names)} |`,
    `| Account | \`${opts.accountHash}\` (a hash, not the id) |`,
    `| Report row | \`tester_reports.id = ${r.id}\` |`,
    ``,
    `**Picture of the screen:**`,
    opts.imageUrl ? `![screen](${opts.imageUrl})` : (screenshotOf(r) ? '(could not be stored)' : '(not included)'),
    ...(opts.imagePath ? [``, `Stored at \`${opts.imagePath}\` on branch \`${MEDIA_BRANCH}\`.`] : []),
    ``,
    `**What they did just before** (oldest first; typed words are never copied here):`,
    '```',
    ...(events.length ? events : ['(nothing recorded)']),
    '```',
    ``,
    `<!-- report-id: ${r.id} -->`,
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
  /** One GitHub REST call: method, path under api.github.com, optional JSON body. */
  github: (method: string, path: string, body?: unknown) => Promise<GitHubResponse>
  /** The row's issue number as the database holds it now; null when none; undefined when it could not be read. */
  readIssueNumber?: (table: string, id: string) => Promise<number | null | undefined>
  /** Writes the issue number back; false when it could not (the column not there yet, or the write refused). */
  writeIssueNumber?: (table: string, id: string, issue: number) => Promise<boolean>
  /** The person's name, to take out of what they wrote. */
  readNames?: (profileId: string) => Promise<string[]>
  hash: (text: string) => Promise<string>
}

export type IssueResult =
  | { result: 'skipped'; why: string }
  | { result: 'already filed'; issue: number | null }
  | { result: 'filed'; issue: number; recorded: boolean }
  | { result: 'failed'; why: string }

const b64 = (s: string) => {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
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

/** Files one report as one issue, at most once. Never throws. */
export async function fileReportIssue(kind: ReportKind, row: AnyReportRow, deps: Partial<ReportIssueDeps>): Promise<IssueResult> {
  try {
    if (!deps.token || !deps.repo || !deps.github || !deps.hash) return { result: 'skipped', why: 'not set up' }
    const d = deps as ReportIssueDeps
    if (!row?.id) return { result: 'skipped', why: 'not a report' }
    const table = kind === 'coach_reply' ? 'coach_reply_reports' : 'tester_reports'
    if (row.github_issue) return { result: 'already filed', issue: row.github_issue }
    const held = d.readIssueNumber ? await d.readIssueNumber(table, row.id) : undefined
    if (held) return { result: 'already filed', issue: held }
    const owner = (kind === 'coach_reply' ? row.user_id : row.profile_id) ?? ''
    const names = owner && d.readNames ? await d.readNames(owner).catch(() => []) : []
    const accountHash = owner ? (await d.hash(owner)).slice(0, 10) : 'unknown'
    // Is it a report at all? Checked before anything is written to GitHub.
    if (!buildIssue(kind, row, { accountHash, names })) return { result: 'skipped', why: 'not a report' }

    if (!(await ensureMediaBranch(d))) return { result: 'failed', why: 'could not reach the media branch' }

    // THE CLAIM: a marker file GitHub will not create twice. A second run stops here.
    const markerPath = `filed/${row.id}.json`
    const claim = await d.github('PUT', `/repos/${d.repo}/contents/${markerPath}`, {
      message: `Claim report ${row.id}`, branch: MEDIA_BRANCH, content: b64(JSON.stringify({ report: row.id, table, issue: null })),
    })
    if (!claim.ok) {
      if (claim.status !== 422) return { result: 'failed', why: `GitHub said ${claim.status} to the claim` }
      // Already claimed: read the number it holds and put it on the row if the row lacks it.
      const got = await d.github('GET', `/repos/${d.repo}/contents/${markerPath}?ref=${MEDIA_BRANCH}`)
      let issue: number | null = null
      try { issue = JSON.parse(atob(String((got.json as { content?: string } | undefined)?.content ?? '').replace(/\s/g, ''))).issue ?? null } catch { issue = null }
      if (issue && d.writeIssueNumber) await d.writeIssueNumber(table, row.id, issue).catch(() => false)
      return { result: 'already filed', issue }
    }
    const claimSha = (claim.json as { content?: { sha?: string } } | undefined)?.content?.sha

    let imageUrl: string | null = null
    let imagePath: string | null = null
    const shot = kind === 'tester_report' ? screenshotOf(row) : null
    if (shot) {
      const path = `media/${row.id}.${shot.ext}`
      const put = await d.github('PUT', `/repos/${d.repo}/contents/${path}`, { message: `Screenshot for report ${row.id}`, branch: MEDIA_BRANCH, content: shot.base64 })
      if (put.ok || put.status === 422) {
        imagePath = path
        imageUrl = `https://github.com/${d.repo}/blob/${MEDIA_BRANCH}/${path}?raw=true`
      }
    }

    const issue = buildIssue(kind, row, { accountHash, names, imageUrl, imagePath })!
    const made = await d.github('POST', `/repos/${d.repo}/issues`, issue)
    const number = (made.json as { number?: number } | undefined)?.number
    if (!made.ok || !number) {
      // Give the claim back, so the next run (or the backfill) can try again.
      if (claimSha) await d.github('DELETE', `/repos/${d.repo}/contents/${markerPath}`, { message: `Release report ${row.id}`, branch: MEDIA_BRANCH, sha: claimSha })
      return { result: 'failed', why: `GitHub said ${made.status} to the issue` }
    }
    if (claimSha) {
      await d.github('PUT', `/repos/${d.repo}/contents/${markerPath}`, {
        message: `Report ${row.id} is issue #${number}`, branch: MEDIA_BRANCH, sha: claimSha,
        content: b64(JSON.stringify({ report: row.id, table, issue: number })),
      })
    }
    const recorded = d.writeIssueNumber ? await d.writeIssueNumber(table, row.id, number).catch(() => false) : false
    return { result: 'filed', issue: number, recorded }
  } catch (e) {
    return { result: 'failed', why: e instanceof Error ? e.message.slice(0, 120) : 'unknown' }
  }
}

/** A short, stable hash of an account id (SHA-256, hex). Works in Deno and Node. */
export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}
