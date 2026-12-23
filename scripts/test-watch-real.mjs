/**
 * THE WATCH APP ITSELF, RUN AND DRAWN (23 Dec 2026). The real screens, workout service, timer service, phone listener and
 * tiles of android/wear run on this machine (Robolectric), at 44 mm, 40 mm and the largest text setting: workouts lived
 * through (left, killed, past midnight, tapped twice), and every screen measured, so a cut button, words that collide, or
 * a control too small to hit fails here. What it cannot prove is in docs/plans/watch-app.md (his real watch).
 *
 *   npm run test:watch-real                    the whole suite, about a minute once the Android parts are here
 *   npm run test:watch-real -- '*Midnight*'    only the tests the patterns name
 *
 * WITHOUT THE ANDROID SDK IT PROVES NOTHING, AND SAYS SO (it fails, never a tick): set ANDROID_HOME. The first run fetches
 * Robolectric's Android images (about 500 MB) to ROBO_JARS, or ~/.cache/pt-robolectric.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..'), android = join(root, 'android')
const nothing = why => { console.error(`\nINCONCLUSIVE: ${why}\nThis run proves NOTHING about the watch app: no test ran.`); process.exit(1) }

const local = join(android, 'local.properties')
const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, existsSync(local) ? /^sdk\.dir=(.*)$/m.exec(readFileSync(local, 'utf8'))?.[1]?.replace(/\\(.)/g, '$1') : null]
  .find(d => d && existsSync(join(d, 'platforms')))
if (!sdk) nothing('there is no Android SDK here (set ANDROID_HOME to one with platform 36).')
if (!existsSync(join(root, 'node_modules', '@capacitor', 'android'))) nothing('the phone app\'s packages are not installed (npm ci), and its Android project needs them.')

// A fresh checkout has no Capacitor plugin folder, which the shared Android build reads.
const plugins = join(android, 'capacitor-cordova-android-plugins', 'cordova.variables.gradle')
if (!existsSync(plugins)) {
  mkdirSync(join(android, 'app', 'src', 'main', 'assets'), { recursive: true })
  // It asks for the built website too, which the watch app has no use for: an empty page stands in, and goes again.
  const dist = join(root, 'dist'), lent = !existsSync(dist)
  if (lent) { mkdirSync(dist); writeFileSync(join(dist, 'index.html'), '<!doctype html><html><head></head><body></body></html>') }
  const made = spawnSync('npx', ['cap', 'update', 'android'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' })
  if (lent) rmSync(dist, { recursive: true, force: true })
  if (!existsSync(plugins)) nothing(`Capacitor could not prepare the Android project:\n${made.stdout}${made.stderr}`)
}

// The Android images Robolectric runs the app on: 16 (his watch), and 14 and 13 for the older-watch checks.
const IMAGES = ['16-robolectric-13921718-i7', '14-robolectric-10818077-i7', '13-robolectric-9030017-i7']
const jars = process.env.ROBO_JARS || join(homedir(), '.cache', 'pt-robolectric')
mkdirSync(jars, { recursive: true })
for (const v of IMAGES) {
  const name = `android-all-instrumented-${v}.jar`, to = join(jars, name)
  if (existsSync(to) && statSync(to).size > 50_000_000) continue
  console.log(`Fetching ${name} (once)`)
  const got = spawnSync('curl', ['-fsSL', '--retry', '3', '-o', `${to}.part`, `https://maven-central.storage-download.googleapis.com/maven2/org/robolectric/android-all-instrumented/${v}/${name}`], { stdio: 'inherit' })
  if (got.status !== 0) { rmSync(`${to}.part`, { force: true }); nothing(`Robolectric's Android image could not be fetched (${name}).`) }
  renameSync(`${to}.part`, to)
}

const results = join(android, 'wear', 'build', 'test-results', 'testDebugUnitTest')
rmSync(results, { recursive: true, force: true })
const pictures = process.env.QA_OUT || join(android, 'wear', 'build', 'qa')
rmSync(pictures, { recursive: true, force: true })
const patterns = process.argv.slice(2)
const started = Date.now()
const win = process.platform === 'win32'
const run = spawnSync(win ? 'gradlew.bat' : './gradlew', ['--init-script', join(root, 'scripts', 'watch-real.init.gradle'), '--max-workers=2', ':wear:testDebugUnitTest', ...patterns.flatMap(p => ['--tests', p])], {
  cwd: android, shell: win, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, env: { ...process.env, ANDROID_HOME: sdk, ROBO_JARS: jars, QA_OUT: pictures },
})
const log = `${run.stdout ?? ''}\n${run.stderr ?? ''}`

// READ FROM THE TESTS' OWN RESULTS, never from the build's last line.
let ran = 0, failed = 0, skipped = 0
const said = []
for (const f of existsSync(results) ? readdirSync(results).filter(x => x.endsWith('.xml')) : []) {
  const x = readFileSync(join(results, f), 'utf8'), head = /<testsuite [^>]*>/.exec(x)?.[0] ?? '', n = k => Number(new RegExp(` ${k}="(\\d+)"`).exec(head)?.[1] ?? 0)
  ran += n('tests'); failed += n('failures') + n('errors'); skipped += n('skipped')
  for (const m of x.matchAll(/<testcase name="([^"]+)" classname="([^"]+)"[^>]*>\s*<failure message="([^"]*)"/g)) said.push(`  FAIL: ${m[2].split('.').pop()} ${m[1]}\n        ${m[3].replace(/&#10;/g, '\n        ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'").replace(/&amp;/g, '&').slice(0, 900)}`)
}
if (ran === 0) { const l = log.split('\n'), at = l.findIndex(x => x.includes('went wrong')); console.error([...l.filter(x => /error:|\.java:\d/.test(x)).slice(0, 30), ...(at < 0 ? [] : l.slice(at, at + 8))].join('\n')); nothing('the watch app or its tests did not build.') }
if (said.length) console.log(said.join('\n'))
console.log(`\n${ran} checks ran (${failed} failed, ${skipped} skipped) in ${Math.round((Date.now() - started) / 1000)} s · pictures of every screen: ${pictures}`)
if (failed > 0 || run.status !== 0) { console.error('watch-real FAILED'); process.exit(1) }
console.log('All watch-real checks passed.')
