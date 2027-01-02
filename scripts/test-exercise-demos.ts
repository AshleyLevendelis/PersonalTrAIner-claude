// ---------------------------------------------------------------------------
// test:exercise-demos: THE BOUGHT CLIPS (his decision 1-2 Jan 2027, docs/plans/exercise-demonstrations-movekit.md).
//
//  1. The map: our exercises only, sound file names, captions in our own words.
//  2. THE LICENCE: this repository is public, so no clip, still or picture of one is ever in it, or in what the site ships.
//  3. The screen: the clip over the YouTube button, less motion respected, nothing of it in the first download.
//  4. Keeping them on the phone: run, against a made-up cache and a made-up server.
//  5. The upload command: run, against a made-up storage server that fails now and then.
//
// The clip on a real screen is verify:exercise-demos; who may read the bucket is test:rls-local §16.
// ---------------------------------------------------------------------------
import { execFileSync, spawn } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'fs'
import { createServer } from 'http'
import { tmpdir } from 'os'
import { join } from 'path'
import vm from 'vm'
import { EXERCISE_DATABASE } from '../src/lib/exercise-db'
import { MACHINE_VERSIONS } from '../src/lib/exercise-machine-versions'
import { PROD_REF } from './db-target.mjs'
import { setSupabaseClient } from '../src/lib/supabase'
import { CLIP_NOTES, clipName, demoFile, demoFor, keepDemos, MOST_FILES_KEPT, NO_CLIP } from '../src/lib/exercise-demos'

/** Ours -> the maker's file name, for the upload command; null where none shows it properly. */
const CLIPS = JSON.parse(readFileSync('scripts/exercise-demo-clips.json', 'utf8')) as Record<string, string | null>
let ran = 0
let failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? `: ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}
const code = (p: string) => readFileSync(p, 'utf8').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const withClip = Object.keys(CLIPS).filter(n => CLIPS[n])
const clips = new Set(withClip.map(n => CLIPS[n]!))
const ourNames = new Set(withClip.map(clipName))

async function main() {
  console.log('\n1. The map')
  const own = new Set(EXERCISE_DATABASE.map(e => e.name))
  const strangers = Object.keys(CLIPS).filter(n => !own.has(n))
  check('every name in it is one of our own exercises', strangers.length === 0, strangers)
  const undecided = EXERCISE_DATABASE.filter(e => !e.retired && !(e.name in CLIPS)).map(e => e.name)
  check('every exercise we prescribe has an answer: a clip, or none', undecided.length === 0, undecided)
  const disagree = [...own].filter(n => !!demoFor(n) !== !!CLIPS[n])
  check('the app and the upload command agree on which have one', disagree.length === 0 && [...NO_CLIP].every(n => CLIPS[n] === null), disagree)
  check('most do', clips.size > 200 && withClip.length > 200, clips.size)
  const badNames = [...clips, ...withClip.map(clipName)].filter(c => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c))
  check('file names are plain words and hyphens, and no two exercises share one', badNames.length === 0 && new Set(withClip.map(clipName)).size === withClip.length, badNames)
  const borrowed = MACHINE_VERSIONS.map(([n]) => n).filter(n => !own.has(n) && demoFor(n))
  check('a near-copy or a machine version never borrows its parent\'s clip', MACHINE_VERSIONS.length > 100 && borrowed.length === 0, borrowed.slice(0, 5))
  const notes = Object.values(CLIP_NOTES)
  check('captions are short, on exercises that have a clip, and about the movement, never the library', notes.length > 5 && Object.keys(CLIP_NOTES).every(n => !!CLIPS[n]) && notes.every(n => n.length <= 120 && !/movekit|library|\bapp'?s?\b|clip is/i.test(n)), notes.filter(n => n.length > 120))
  check('an exercise without one has none, and so has a name we do not hold', demoFor('Chin-Ups') === null && demoFor('Close-Grip Barbell Bench Press Of Nowhere') === null && demoFor('toString') === null)

  console.log('\n2. The licence: none of it in this public repository')
  /** A film, any .webp, or a picture named after one of the clips. */
  const licensed = (files: string[]) => files.filter(f => {
    const name = f.split('/').pop()!.toLowerCase()
    const stem = name.replace(/\.[a-z0-9]+$/, '')
    return /\.(mp4|m4v|mov|webm|webp|avif|gif|zip)$/.test(name) || (/\.(png|jpe?g|svg)$/.test(name) && (clips.has(stem) || ourNames.has(stem) || /movekit|real-demo/.test(name)))
  })
  check('the detector sees a clip, a still, a screenshot of one and the zip', licensed(['a/b/push-up.mp4', 'push-up.webp', 'docs/push-up.png', 'docs/real-demo-x.png', 'clips.zip']).length === 5)
  check('...and leaves our own pictures alone', licensed(['public/icon-512.png', 'docs/design/watch/watch-look.png', 'src/lib/exercise-demos.ts']).length === 0)
  const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64e6 }).split('\n').filter(Boolean)
  const tracked = git('ls-files')
  check('nothing tracked by git', tracked.length > 500 && licensed(tracked).length === 0, licensed(tracked))
  const waiting = git('ls-files', '--others', '--exclude-standard')
  check('nothing lying here ready to be added', licensed(waiting).length === 0, licensed(waiting))
  const walk = (dir: string): string[] => existsSync(dir) ? readdirSync(dir).flatMap(n => { const p = `${dir}/${n}`; return statSync(p).isDirectory() ? walk(p) : [p] }) : []
  const shipped = ['public', 'dist', 'android/app/src/main/assets', 'ios/App/App/public'].flatMap(walk)
  check('nothing in what the site or the phone app ships', shipped.length > 0 && licensed(shipped).length === 0, licensed(shipped))

  console.log('\n3. The screen')
  const sheet = code('src/components/exercise/ExerciseDetailDialog.tsx')
  const howto = sheet.slice(sheet.indexOf('<TabsContent value="howto"'))
  const at = { clip: howto.indexOf('<ExerciseDemo '), youtube: howto.indexOf('data-testid="howto-video-search"') }
  check('on How to, the clip comes first and the YouTube button under it', at.clip > 0 && at.youtube > at.clip, at)
  check('...and the button depends on the exercise alone, never on the clip', /\{exerciseName && \(\s*<a\s+href=\{formVideoUrl\(exerciseName\)\}/.test(howto))
  const player = code('src/components/exercise/ExerciseDemo.tsx')
  check('less motion is asked about before it plays by itself', /if \(!wantsLessMotion\(\)\) v\.play\(\)/.test(player) && /prefers-reduced-motion: reduce/.test(player) && !/autoPlay/.test(player))
  check('silent, looping, in the page', /\bmuted\b/.test(player) && /\bloop\b/.test(player) && /playsInline/.test(player))
  check('the maker is never named on screen', !/movekit/i.test(sheet + player))
  const src = git('ls-files', 'src').concat(git('ls-files', '--others', '--exclude-standard', 'src')).filter(f => /\.tsx?$/.test(f) && existsSync(f))
  const eager = src.filter(f => !f.endsWith('lib/exercise-demos.ts') && /from ['"][^'"]*exercise-demos['"]/.test(code(f)))
  check('its code is fetched when needed, never in the first download', src.length > 300 && eager.length === 0, eager)
  check('...by the sheet and by the Exercise tab', /import\('@\/lib\/exercise-demos'\)/.test(player) && /import\('@\/lib\/exercise-demos'\)/.test(code('src/components/exercise/ExerciseTab.tsx')))
  // The app's own worker, tidying up after an update.
  const names = ['shell-v0', 'assets-v0', 'exercise-demos-v1']
  const gone: string[] = []
  const heard: Record<string, (e: unknown) => void> = {}
  const self = { addEventListener: (n: string, f: (e: unknown) => void) => { heard[n] = f }, clients: { claim: async () => {} }, location: { origin: 'https://x' } }
  vm.runInContext(readFileSync('public/sw.js', 'utf8'), vm.createContext({ self, URL, caches: { keys: async () => names, delete: async (n: string) => { gone.push(n); return true }, open: async () => ({}) } }))
  let tidied: Promise<unknown> = Promise.resolve()
  heard.activate?.({ waitUntil: (p: Promise<unknown>) => { tidied = p } })
  await tidied
  check('an update clears the old app files and leaves the clips', gone.includes('shell-v0') && gone.includes('assets-v0') && !gone.includes('exercise-demos-v1'), gone)

  console.log('\n4. On the phone')
  const store = new Map<string, Response>()
  const keyOf = (k: unknown) => (typeof k === 'string' ? k : (k as { url: string }).url)
  const cache = {
    match: async (k: unknown) => store.get(keyOf(k))?.clone(), put: async (k: unknown, r: Response) => { store.delete(keyOf(k)); store.set(keyOf(k), r) },
    keys: async () => [...store.keys()].map(url => ({ url })), delete: async (k: unknown) => store.delete(keyOf(k)),
  }
  Object.defineProperty(globalThis, 'caches', { value: { open: async () => cache }, configurable: true })
  const phone = { onLine: true, connection: { saveData: false } }
  Object.defineProperty(globalThis, 'navigator', { value: phone, configurable: true })
  let asked: string[] = []
  let answer: (p: string) => { data: Blob | null; error: unknown } = () => ({ data: new Blob(['x']), error: null })
  let session: object | null = { user: {} }
  setSupabaseClient({ auth: { getSession: async () => ({ data: { session } }) }, storage: { from: () => ({ download: async (p: string) => { asked.push(p); return answer(p) } }) } } as never)
  const first = await demoFile('push-up', 'mp4')
  const second = await demoFile('push-up', 'mp4')
  check('fetched once, then read from the phone, and typed as a film', first?.type === 'video/mp4' && second?.type === 'video/mp4' && asked.length === 1, { asked, first: first?.type, second: second?.type })
  answer = () => ({ data: null, error: { message: 'Failed to fetch' } })
  asked = []
  const lost = [await demoFile('pull-ups', 'mp4'), await demoFile('pull-ups', 'mp4')]
  check('a lost signal gives nothing, and is asked again next time', lost.every(x => x === null) && asked.length === 2, asked)
  answer = () => ({ data: null, error: { status: 404 } })
  asked = []
  const absent = [await demoFile('pull-ups', 'mp4'), await demoFile('pull-ups', 'mp4')]
  check('"not here" is remembered while the app is open', absent.every(x => x === null) && asked.length === 1, asked)
  asked = []; session = null
  await demoFile('arnold-press', 'mp4'); await demoFile('arnold-press', 'mp4')
  check('...but not one given while nobody was signed in yet', asked.length === 2, asked)
  session = { user: {} }
  answer = () => { throw new Error('boom') }
  check('a call that throws is no clip, not an error', (await demoFile('front-squat', 'mp4').catch(() => 'threw')) === null)
  answer = () => ({ data: new Blob(['x']), error: null })
  const some = withClip.slice(20, 26)
  const files = new Set(some.flatMap(n => [`${clipName(n)}.webp`, `${clipName(n)}.mp4`]))
  asked = []
  phone.connection.saveData = true; await keepDemos(some)
  check('a phone saving data is left alone', asked.length === 0, asked)
  phone.connection.saveData = false; phone.onLine = false; await keepDemos(some)
  check('...and nothing is tried with no signal', asked.length === 0, asked)
  phone.onLine = true; await keepDemos([...some, ...some, 'Chin-Ups'])
  check('the week: still and clip of each, once', asked.length === files.size && asked.every(f => files.has(f)), asked)
  check('...the first exercise first', asked[0] === `${clipName(some[0])}.webp` && asked.indexOf(`${clipName(some[0])}.mp4`) < 4, asked.slice(0, 4))
  asked = []; await keepDemos(some)
  check('...and never again once held', asked.length === 0, asked)
  for (let i = 0; i < MOST_FILES_KEPT + 5; i++) await demoFile(`filler-${i}`, 'mp4')
  check('it holds a set number of files, the oldest going first', store.size === MOST_FILES_KEPT && store.has(`/__exercise-demos/filler-${MOST_FILES_KEPT + 4}.mp4`) && !store.has('/__exercise-demos/push-up.mp4') && MOST_FILES_KEPT >= 100 && MOST_FILES_KEPT <= 450, store.size)

  console.log('\n5. The upload command')
  const dir = mkdtempSync(join(tmpdir(), 'demos upload '))
  const inner = join(dir, 'clips'); mkdirSync(inner)
  const sourceFiles = [...clips].flatMap(c => [`${c}.mp4`, `${c}.webp`])
  sourceFiles.forEach((f, i) => writeFileSync(join(inner, f), 'z'.repeat(10 + i)))
  // What the app will ask for, in its own spelling: the upload must have made exactly these, each from the right clip.
  const wanted = withClip.flatMap(n => [`${demoFor(n)?.clip}.mp4`, `${demoFor(n)?.clip}.webp`])
  const sizeOf = new Map(withClip.flatMap(n => ['mp4', 'webp'].map(k => [`${clipName(n)}.${k}`, 10 + sourceFiles.indexOf(`${CLIPS[n]}.${k}`)] as const)))
  writeFileSync(join(inner, 'notes.txt'), 'not a clip')
  const bucket = new Map<string, number>()
  const wrongType: string[] = []
  const seenKeys = new Set<string>()
  let bucketThere = true, isPublic = false, failEvery = 7, posts = 0
  const neverStores = new Set<string>()
  const server = createServer((req, res) => {
    const body: Buffer[] = []
    req.on('data', b => body.push(b)).on('end', () => {
      const say = (s: number, o: unknown) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)) }
      const url = req.url ?? ''
      seenKeys.add(String(req.headers.apikey))
      if (url === '/storage/v1/bucket/exercise-demos') return bucketThere ? say(200, { id: 'exercise-demos', public: isPublic }) : say(400, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' })
      if (url === '/storage/v1/object/list/exercise-demos') {
        const { offset = 0, limit = 100 } = JSON.parse(Buffer.concat(body).toString()) as { offset?: number; limit?: number }
        return say(200, [...bucket].slice(offset, offset + limit).map(([name, size]) => ({ name, metadata: { size } })))
      }
      if (req.method === 'POST' && url.startsWith('/storage/v1/object/exercise-demos/')) {
        const name = url.split('/').pop()!
        if (++posts % failEvery === 0) return say(503, { message: 'busy' })
        if (req.headers['content-type'] !== (name.endsWith('mp4') ? 'video/mp4' : 'image/webp')) wrongType.push(name)
        if (bucket.has(name) && req.headers['x-upsert'] !== 'true') return say(409, { message: 'Duplicate' })
        if (!neverStores.has(name)) bucket.set(name, Buffer.concat(body).length)
        return say(200, { Key: name })
      }
      say(404, {})
    })
  })
  await new Promise<void>(r => server.listen(0, () => r()))
  const port = (server.address() as { port: number }).port
  const SECRET = 'sb_secret_this_must_never_be_printed'
  const upload = (args: string[], env: Record<string, string> = { DEMOS_SUPABASE_URL: `http://127.0.0.1:${port}`, DEMOS_SUPABASE_KEY: SECRET }) => new Promise<{ code: number | null; out: string }>(r => {
    const clean = { ...process.env, NODE_USE_ENV_PROXY: '', ...env } as Record<string, string>
    const p = spawn(process.execPath, ['scripts/demos-upload.mjs', ...args], { env: clean, stdio: ['ignore', 'pipe', 'pipe'] })
    let out = ''
    p.stdout.on('data', d => { out += d }); p.stderr.on('data', d => { out += d })
    p.on('close', code => r({ code, out }))
  })
  // Two files there already: one right, one an older size that must be replaced.
  bucket.set(wanted[0], sizeOf.get(wanted[0])!); bucket.set(wanted[1], 3)
  const sent = await upload(dir.split(' '))
  check('every file goes up under the name the app asks for, through a folder name with spaces, a folder inside it and a server that is busy now and then', sent.code === 0 && bucket.size === wanted.length && wanted.every(f => bucket.get(f) === sizeOf.get(f)) && sent.out.includes(`${wanted.length} of ${wanted.length} files are in the bucket on`), sent.out.slice(-300))
  check('...typed as what they are, one already there skipped, one of another size replaced', wrongType.length === 0 && sent.out.includes('1 already there') && bucket.get(wanted[1]) === sizeOf.get(wanted[1]), { wrongType, size: bucket.get(wanted[1]) })
  check('...and the key is used and never printed', seenKeys.has(SECRET) && !sent.out.includes('this_must_never'))
  posts = 0
  const again = await upload([dir])
  check('run again, it sends nothing', again.code === 0 && posts === 0 && again.out.includes('0 to upload'), again.out.slice(-200))
  bucket.delete(wanted[5]); neverStores.add(wanted[5])
  const short = await upload([dir])
  check('a file that says it went and is not there: not a success', short.code === 1 && short.out.includes(`${wanted.length - 1} of ${wanted.length} files`), short.out.slice(-300))
  bucketThere = false
  const early = await upload([dir])
  check('no bucket yet: says to run the database step first', early.code === 1 && /db:push-both/.test(early.out), early.out.slice(-200))
  bucketThere = true; isPublic = true; posts = 0
  const open = await upload([dir])
  check('a PUBLIC bucket is refused before anything goes up', open.code === 1 && /PUBLIC/.test(open.out) && posts === 0, open.out.slice(-200))
  isPublic = false
  rmSync(join(inner, sourceFiles[9]))
  const half = await upload([dir])
  check('half a folder is refused, naming what is missing', half.code === 1 && half.out.includes(sourceFiles[9]) && posts === 0, half.out.slice(-200))
  writeFileSync(join(inner, sourceFiles[9]), 'zz')
  const prod = await upload(['prod', dir], { DEMOS_SUPABASE_URL: '', DEMOS_SUPABASE_KEY: '' })
  check('production is named, and needs the phrase typed by a person', prod.code === 1 && prod.out.includes(`PRODUCTION (${PROD_REF})`) && /yes-production/.test(prod.out), prod.out.slice(-300))
  const scripts = (JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> }).scripts
  check('the two commands: TEST unless the name says production', scripts['demos:upload'] === 'node scripts/demos-upload.mjs' && scripts['demos:upload:prod'] === 'node scripts/demos-upload.mjs prod')
  server.close()
  rmSync(dir, { recursive: true, force: true })
}

main().catch(e => { failures++; console.error(e) }).finally(() => {
  console.log(`\n${ran} checks ran.`)
  if (failures > 0) { console.error(`${failures} check(s) failed`); process.exit(1) }
  console.log('The exercise clips are wired, kept and never in the repository.')
  process.exit(0)
})
