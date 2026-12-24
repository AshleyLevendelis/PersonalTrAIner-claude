// ---------------------------------------------------------------------------
// THE WATCH'S OWN CLASSES, RUNNING BESIDE THE PHONE APP (verify:watch-joined). Compiles android/wear's TodayStore, PhoneLink,
// SetLog, LiftFlow and WatchSync as they stand, with the machine's clock swapped for the page's, against the few Android
// calls they make (this folder), and starts Wrist.java. WITHOUT A JAVA COMPILER OR org.json IT PROVES NOTHING, AND SAYS SO.
// ---------------------------------------------------------------------------
import { spawn, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const WEAR = fileURLToPath(new URL('../../android/wear/src/main/java/uk/co/personaltrainerapp/wear/', import.meta.url))
const REAL = ['TodayStore', 'PhoneLink', 'SetLog', 'LiftFlow', 'WatchSync', 'Protocol', 'PhoneTimer', 'IntervalFlow']
const nothing = why => { console.error(`\nINCONCLUSIVE: ${why}\nThis run proves NOTHING about the watch and the phone together: no check ran.`); process.exit(1) }

/** org.json, the reader Android has built in: kept beside the watch checks' other parts, fetched once. */
function jsonJar() {
  const dir = process.env.ROBO_JARS || join(homedir(), '.cache', 'pt-robolectric'), jar = join(dir, 'json-20250517.jar')
  if (existsSync(jar)) return jar
  mkdirSync(dir, { recursive: true })
  const got = spawnSync('curl', ['-fsSL', '--retry', '3', '-o', jar, 'https://maven-central.storage-download.googleapis.com/maven2/org/json/json/20250517/json-20250517.jar'], { stdio: 'inherit' })
  if (got.status !== 0) { rmSync(jar, { force: true }); nothing('org.json could not be fetched.') }
  return jar
}

/** Compiled once: a check that runs its parts side by side hands the folder on (WRIST_OUT). */
const lent = process.env.WRIST_OUT
export const dir = lent || mkdtempSync(join(tmpdir(), 'wrist-'))
const running = new Set()
process.on('exit', () => { for (const j of running) j.kill(); if (!lent) rmSync(dir, { recursive: true, force: true }) })
const jar = jsonJar()
if (!lent) {
for (const f of REAL) {
  const src = readFileSync(join(WEAR, `${f}.java`), 'utf8')
  writeFileSync(join(dir, `${f}.java`), src.replaceAll('System.currentTimeMillis()', 'Clock.now()').replaceAll('new Date()', 'new Date(Clock.now())'))
}
copyFileSync(join(HERE, 'Wrist.java'), join(dir, 'Wrist.java'))
const stubs = readdirSync(HERE, { recursive: true }).map(String).filter(f => /^(android|com)[\\/].*\.java$/.test(f)).map(f => join(HERE, f))
const built = spawnSync('javac', ['-encoding', 'UTF-8', '-cp', jar, '-d', join(dir, 'out'), ...[...REAL, 'Wrist'].map(f => join(dir, `${f}.java`)), ...stubs], { encoding: 'utf8' })
if (built.error) nothing('there is no Java compiler here (javac, 17 or later).')
if (built.status !== 0) { console.error(`    ✗ the watch's classes do not compile on their own:\n${built.stderr.replace(/^(Picked up|Note:).*\n/gm, '')}`); process.exit(1) }
}

/** A watch, new out of its box. `tell(cmd, args)` answers with what its set screen then shows; an error stops the run. */
export function wrist() {
  const java = spawn('java', ['-Dstdout.encoding=UTF-8', '-cp', [join(dir, 'out'), jar].join(delimiter), 'uk.co.personaltrainerapp.wear.Wrist'], { stdio: ['pipe', 'pipe', 'ignore'] })
  const asked = []
  createInterface({ input: java.stdout }).on('line', l => {
    const r = JSON.parse(l), [cmd, answer] = asked.shift()
    if (r.error) { console.error(`    ✗ the watch failed on "${cmd}": ${r.error}`); process.exit(1) }
    answer(r)
  })
  running.add(java)
  return { tell: (cmd, args = {}) => new Promise(answer => { asked.push([cmd, answer]); java.stdin.write(`${JSON.stringify({ cmd, ...args })}\n`) }), off: () => { running.delete(java); java.kill() } }
}
