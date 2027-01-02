// ---------------------------------------------------------------------------
// PUT THE EXERCISE CLIPS IN THE PRIVATE BUCKET (docs/handover/exercise-demos-go-live.md).
//
//   npm run demos:upload -- "C:\Users\me\Downloads\clips"         -> TEST
//   npm run demos:upload:prod -- "C:\Users\me\Downloads\clips"    -> PRODUCTION (asks for yes-production)
//
// WHY A SCRIPT AND NOT THE REPOSITORY. The repository is public and the clips' licence forbids publishing them, so they
// go from the folder on this computer straight to the private bucket and are never in git.
//
// WHY A SECOND COMMAND FOR PRODUCTION, NOT A FLAG. PowerShell can swallow the `--` npm needs, and npm then keeps a
// `--production` for itself: the upload would go to TEST while looking right. A name cannot be swallowed.
//
// THE KEY. Writing to the bucket needs the project's service key. It is asked of the Supabase CLI, which is already
// logged in on this computer, held in memory for this run, and never printed or saved.
//
// Safe to run again: a file already there at the same size is left alone. It finishes by LISTING the bucket, and says
// it worked only if every file is there. Plain Node, nothing to install.
// ---------------------------------------------------------------------------

import { spawnSync } from 'child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'fs'
import { join, resolve } from 'path'
import { PROD_REF, TEST_REF, nameOf, confirmProduction } from './db-target.mjs'

const BUCKET = 'exercise-demos'
const AT_ONCE = 6
const TRIES = 4
const TYPES = { mp4: 'video/mp4', webp: 'image/webp' }
const FILE = /^[a-z0-9]+(-[a-z0-9]+)*\.(mp4|webp)$/

const stop = why => { console.error(`\n${why}`); process.exit(1) }
const pause = ms => new Promise(r => setTimeout(r, ms))

// --- what, and where to -------------------------------------------------------------------------------------------
const args = process.argv.slice(2).filter(a => a !== '--')
const words = args.filter(a => a !== 'prod' && a !== '--production')
// For a test run from a machine with no Supabase login: both or neither. Naming production this way still asks.
const { DEMOS_SUPABASE_URL: urlGiven, DEMOS_SUPABASE_KEY: keyGiven } = process.env
if (!!urlGiven !== !!keyGiven) stop('Set both DEMOS_SUPABASE_URL and DEMOS_SUPABASE_KEY, or neither.')
const ref = urlGiven ? new URL(urlGiven).hostname.split('.')[0] : args.length !== words.length ? PROD_REF : TEST_REF
const base = (urlGiven ?? `https://${ref}.supabase.co`).replace(/\/+$/, '')
const label = nameOf(ref)

if (words.length === 0) stop('Which folder? For example:  npm run demos:upload:prod -- "C:\\Users\\me\\Downloads\\clips"')
// A path with spaces and no quotes arrives in pieces: put back together, it is still the folder.
const folder = resolve(words.join(' ').replace(/^["']|["']$/g, ''))
if (!existsSync(folder) || !statSync(folder).isDirectory()) stop(`There is no folder at ${folder}. Nothing was uploaded.`)

/** The clips in a folder, or in the one folder inside it (Windows unzips "clips.zip" to clips\clips). */
function clipsIn(dir, deeper = 2) {
  const entries = readdirSync(dir, { withFileTypes: true })
  const files = entries.filter(e => e.isFile() && FILE.test(e.name)).map(e => ({ name: e.name, path: join(dir, e.name), size: statSync(join(dir, e.name)).size }))
  if (files.length > 0 || deeper === 0) return files
  return entries.filter(e => e.isDirectory() && e.name !== '__MACOSX').map(e => clipsIn(join(dir, e.name), deeper - 1)).find(f => f.length > 0) ?? []
}
const found = clipsIn(folder)
if (found.length === 0) stop(`No clips (.mp4 and .webp) found in ${folder}. Nothing was uploaded.`)

// EACH CLIP GOES UP UNDER OUR NAME FOR THE EXERCISE (src/lib/exercise-demos.ts clipName), so two exercises that share a
// clip are two files. EVERY ONE MUST BE HERE: a half-copied folder would "succeed" and leave exercises with no clip.
const nameOfClip = exercise => exercise.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const clipList = JSON.parse(readFileSync(new URL('./exercise-demo-clips.json', import.meta.url), 'utf8'))
const byName = new Map(found.map(f => [f.name, f]))
const wanted = Object.entries(clipList).filter(([, clip]) => clip).flatMap(([exercise, clip]) => ['mp4', 'webp'].map(kind => ({ name: `${nameOfClip(exercise)}.${kind}`, from: `${clip}.${kind}` })))
const absent = [...new Set(wanted.map(w => w.from))].filter(f => !byName.has(f))
if (absent.length > 0) stop(`${absent.length} files the app needs are not in ${folder}, for example ${absent.slice(0, 3).join(', ')}.\nIs this the whole folder? Nothing was uploaded.`)
const files = wanted.map(w => ({ ...byName.get(w.from), name: w.name }))
const empty = files.filter(f => f.size === 0)
if (empty.length > 0) stop(`${empty.length} files are empty, for example ${empty[0].path}. Unzip the folder again. Nothing was uploaded.`)

console.log(`Clips for ${files.length / 2} exercises, ${files.length} files, from ${folder}`)
console.log(`Going to ${label} (${ref}), private bucket "${BUCKET}".`)
if (ref === PROD_REF && !(await confirmProduction())) stop('Not confirmed. Nothing was uploaded.')

// --- the key ------------------------------------------------------------------------------------------------------
/** Every full service key in the CLI's JSON, the older kind first. A masked one ("sb_secret_ab…") is no use. */
function keysIn(text) {
  const from = text.search(/[[{]/)
  let found
  try { found = JSON.parse(text.slice(from)) } catch { return [] }
  const rows = []
  const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (typeof v.api_key === 'string') rows.push(v); else Object.values(v).forEach(walk) } }
  walk(found)
  const older = rows.filter(r => r.name === 'service_role' && /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(r.api_key))
  const newer = rows.filter(r => /^sb_secret_[\w-]{20,}$/.test(r.api_key))
  return [...older, ...newer].map(r => r.api_key)
}
/** One ask of the CLI. Its own messages are shown (a login prompt must be seen); what it answers never is. */
function askCli(extra) {
  const cmd = ['supabase', 'projects', 'api-keys', '--project-ref', ref, ...extra, '--output', 'json']
  const o = { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] }
  // One command string on Windows, for the reason db-target.mjs gives; the ref is one of our own two.
  const r = process.platform === 'win32' ? spawnSync(['npx', ...cmd].join(' '), { ...o, shell: true }) : spawnSync('npx', cmd, o)
  return r.status === 0 ? keysIn(r.stdout ?? '') : []
}

const call = (key, path, init = {}) => fetch(`${base}/storage/v1/${path}`, { ...init, headers: { apikey: key, Authorization: `Bearer ${key}`, ...init.headers } })

/** 'ok', 'no-bucket' or 'refused' (a key this project no longer takes). */
async function tryKey(key) {
  const r = await call(key, `bucket/${BUCKET}`)
  if (r.ok) {
    const b = await r.json()
    if (b.public) stop(`The bucket on ${label} is PUBLIC, which the clips' licence forbids. Nothing was uploaded. Run npm run db:push-both, then this again.`)
    return 'ok'
  }
  const said = await r.text()
  return /not found/i.test(said) ? 'no-bucket' : 'refused'
}
let key = null
let noBucket = false
for (const ask of urlGiven ? [() => [keyGiven]] : [() => askCli([]), () => askCli(['--reveal'])]) {
  for (const k of ask()) {
    const verdict = await tryKey(k).catch(e => stop(`Could not reach ${label}: ${e.cause?.code ?? e.message}. Check the connection, or the project may be paused. Nothing was uploaded.`))
    if (verdict === 'ok') { key = k; break }
    if (verdict === 'no-bucket') noBucket = true
  }
  if (key || noBucket) break
}
if (noBucket) stop(`There is no "${BUCKET}" bucket on ${label} yet. Run  npm run db:push-both  first, then this again. Nothing was uploaded.`)
if (!key) stop(`Could not get a working key for ${label} from the Supabase CLI. Run  npx supabase login  and then this again. Nothing was uploaded.`)

// --- upload, then count ---------------------------------------------------------------------------------------------
async function inBucket() {
  const sizes = new Map()
  for (let offset = 0; ; offset += 1000) {
    const r = await call(key, `object/list/${BUCKET}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: '', limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }) })
    if (!r.ok) stop(`Could not list the bucket on ${label} (${r.status}).`)
    const page = await r.json()
    for (const f of page) sizes.set(f.name, Number(f.metadata?.size ?? -1))
    if (page.length < 1000) return sizes
  }
}

const before = await inBucket()
const queue = files.filter(f => before.get(f.name) !== f.size)
console.log(`${files.length - queue.length} already there, ${queue.length} to upload.`)
const total = queue.length
let done = 0
const failed = []
async function upload(f) {
  let why = ''
  for (let t = 1; t <= TRIES; t++) {
    try {
      const r = await call(key, `object/${BUCKET}/${f.name}`, {
        method: 'POST',
        headers: { 'Content-Type': TYPES[f.name.split('.').pop()], 'x-upsert': 'true', 'cache-control': 'max-age=31536000' },
        body: readFileSync(f.path),
      })
      if (r.ok) return null
      why = `${r.status} ${(await r.text()).slice(0, 160)}`
    } catch (e) { why = String(e.cause?.code ?? e.message) }
    if (t < TRIES) await pause(700 * 2 ** t)
  }
  return why
}
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  while (queue.length > 0) {
    const f = queue.shift()
    const why = await upload(f)
    if (why) failed.push(`${f.name}: ${why}`)
    done++
    if (done % 50 === 0 || done === total) console.log(`  ${done} of ${total}`)
  }
}))
for (const f of failed.slice(0, 5)) console.error(`  did not go: ${f}`)

const after = await inBucket()
const there = files.filter(f => after.get(f.name) === f.size).length
console.log(`\n${there} of ${files.length} files are in the bucket on ${label}.`)
if (there !== files.length) stop('Some are missing. Run the same command again: it only sends what is not there.')
console.log('Done. Open an exercise in the app and tap "About this exercise": the clip is at the top of How to.')
