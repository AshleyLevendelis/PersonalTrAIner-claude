// test:native-shell — THE PHONE APP'S SHELL ON ANDROID: BACK, THE SYSTEM BARS AND THE LISTEN BUTTON (his device test,
// 29 Nov 2026, B4, B5 and W4).
//
//   B4  The phone's Back closed the whole app everywhere: the activity finished on Back, so the web view's history,
//       which every open sheet steps into (src/lib/back-closes.ts, his 18 Nov ruling), never moved.
//   B5  Screens ran under the status and navigation bars (the tour's Next under the phone's Back).
//   W4  The coach's listen button was never drawn: the Android web view has no speechSynthesis.
//
// The native halves (MainActivity, SpeechPlugin) need Android to compile and a phone to run, both Ashley's, so they
// are held here by what their source says. The web half (native-speech.ts) is run, against a fake plugin, through the
// app's own read-aloud.ts, the code the button calls. What this cannot prove: that Back, the bars and the voice
// behave on a real phone. That is his rebuild and re-test.
import { readFileSync, readdirSync, statSync } from 'fs'
import { createRequire } from 'module'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { installNativeSpeech, makeNativeSynth, NativeUtterance, type SpeechPluginLike } from '../src/lib/native-speech'
import { deviceSynth, makeReadAloud } from '../src/lib/read-aloud'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/<!--[\s\S]*?-->/g, '')
let ran = 0, failures = 0
const check = (label: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.log(`  FAIL: ${label}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}
/** The body of a Java method, braces balanced. */
const body = (src: string, name: string): string => {
  const at = src.search(new RegExp(`\\bvoid\\s+${name}\\s*\\(`))
  if (at < 0) return ''
  const open = src.indexOf('{', at)
  let depth = 0
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1)
  }
  return ''
}
const tick = () => new Promise(r => setTimeout(r, 0))

async function main() {
  const activity = strip(read('android/app/src/main/java/uk/co/personaltrainerapp/MainActivity.java'))
  const onCreate = body(activity, 'onCreate')

  console.log('\n1. Back asks the app what to do: close the top layer, else Home, else leave (B4, the lead\'s S1-S2)')
  {
    const back = body(activity, 'handleOnBackPressed')
    const ask = (activity.match(/ASK_WEB_BACK\s*=\s*"([^\n]*)";/) ?? [])[1] ?? ''
    check('a Back handler is added to the activity\'s dispatcher', /getOnBackPressedDispatcher\(\)\.addCallback\(/.test(activity))
    check('...and onCreate adds it, after the bridge starts', onCreate.indexOf('super.onCreate') >= 0 && onCreate.indexOf('backGoesBackInTheApp()') > onCreate.indexOf('super.onCreate'))
    check('Back asks the page (window.__ptBack), safely when the page has no answer', /evaluateJavascript\(ASK_WEB_BACK,/.test(back) && /window\.__ptBack\?String\(window\.__ptBack\(\)\):'none'/.test(ask) && /catch\(e\)\{return 'none'\}/.test(ask), ask)
    check('"handled" does nothing more (the page closed a layer or went Home)', /if \(a\.equals\("handled"\)\) return;/.test(back))
    check('"exit" leaves the app, even with history behind (Home after launch: the lead\'s S1)', /if \(a\.equals\("exit"\)\) \{ leaveApp\(this\); return; \}/.test(back))
    const handled = back.indexOf('"handled"'), exit = back.indexOf('"exit"'), goBack = back.indexOf('web.goBack()')
    check('...and only a page with no answer falls back to the web view\'s own history step', handled >= 0 && exit > handled && goBack > exit && /if \(web\.canGoBack\(\)\) web\.goBack\(\);\s*else leaveApp\(this\);/.test(back))
    const leave = body(activity, 'leaveApp')
    check('leaving steps this handler aside, so the phone\'s own Back runs rather than this one again', /setEnabled\(false\);\s*getOnBackPressedDispatcher\(\)\.onBackPressed\(\);\s*self\.setEnabled\(true\)/.test(leave.replace('self.setEnabled(false)', 'setEnabled(false)')), leave)
    const web = strip(read('src/lib/back-closes.ts'))
    check('the web side still closes the top layer on the history step back (popstate)', /addEventListener\(\s*['"]popstate['"]/.test(web))
  }

  console.log('\n2. The page sits between the status bar and the navigation bar (B5)')
  {
    const fit = body(activity, 'fitBetweenTheSystemBars')
    check('onCreate fits the page after the bridge starts (so it replaces Capacitor\'s own listener)', onCreate.indexOf('fitBetweenTheSystemBars()') > onCreate.indexOf('super.onCreate'))
    check('the window is drawn edge to edge on every Android, so the padding is the one rule everywhere', /setDecorFitsSystemWindows\(getWindow\(\),\s*false\)/.test(fit))
    check('the bars and the camera cut-out are read', /Type\.systemBars\(\)\s*\|\s*WindowInsetsCompat\.Type\.displayCutout\(\)/.test(fit))
    check('the page is padded by them on all four sides, and by the keyboard at the bottom while it is up', /setPadding\(bars\.left,\s*bars\.top,\s*bars\.right,\s*Math\.max\(bars\.bottom,\s*keyboard\.bottom\)\)/.test(fit), fit.slice(0, 400))
    check('...and the web view is told there is nothing left to avoid, so no screen pads twice', /setInsets\(barsAndCutout,\s*Insets\.NONE\)/.test(fit) && /setInsets\(WindowInsetsCompat\.Type\.ime\(\),\s*Insets\.NONE\)/.test(fit))
    const cfg = strip(read('capacitor.config.ts'))
    check('Capacitor\'s own inset handling (whose CSS injection failed at every start) is off', /SystemBars:\s*\{[^}]*insetsHandling:\s*'disable'/.test(cfg), cfg)
    check('...and the bars\' icons are light, for the dark page', /SystemBars:\s*\{[^}]*style:\s*'DARK'/.test(cfg))
    const styles = strip(read('android/app/src/main/res/values/styles.xml'))
    const theme = (styles.match(/<style name="AppTheme\.NoActionBar"[\s\S]*?<\/style>/) ?? [''])[0]
    const colour = (read('android/app/src/main/res/values/app_colors.xml').match(/name="app_bars_background">([^<]+)</) ?? [])[1] ?? ''
    const nightshift = (read('src/index.css').match(/\[data-theme="nightshift"\]\s*\{[^}]*?--background:\s*(#[0-9A-Fa-f]{6})/) ?? [])[1] ?? ''
    check('behind the bars is the window colour of the theme the app runs in', /android:windowBackground">@color\/app_bars_background</.test(theme), theme)
    check('...which is the app\'s own Nightshift background', nightshift !== '' && colour.toUpperCase() === nightshift.toUpperCase(), { colour, nightshift })
  }

  console.log('\n3. The listen button speaks with the phone\'s own voice on Android (W4)')
  {
    check('MainActivity registers the speech plugin before the bridge starts', onCreate.indexOf('registerPlugin(SpeechPlugin.class)') >= 0 && onCreate.indexOf('registerPlugin(SpeechPlugin.class)') < onCreate.indexOf('super.onCreate'))
    const plugin = strip(read('android/app/src/main/java/uk/co/personaltrainerapp/SpeechPlugin.java'))
    check('the plugin is named "Speech", as the web side asks for it', /@CapacitorPlugin\(name\s*=\s*"Speech"\)/.test(plugin) && /registerPlugin<SpeechPluginLike>\('Speech'\)/.test(read('src/lib/native-speech.ts')))
    check('it reads with QUEUE_FLUSH (one at a time) and answers every speak, stopped ones included', /QUEUE_FLUSH/.test(plugin) && /onStop\([^)]*\)\s*\{\s*finish\(id,\s*false\)/.test(plugin) && /onDone\(String id\)\s*\{\s*finish\(id,\s*true\)/.test(plugin))
    check('no engine is started at app start: available() only asks whether one is installed', !/public void load\(\)/.test(plugin) && /queryIntentServices\(new Intent\(TextToSpeech\.Engine\.INTENT_ACTION_TTS_SERVICE\)/.test(body(plugin, 'available')) && !/engine\(\)/.test(body(plugin, 'available')))
    check('a speak while the engine starts waits for it (the lead\'s NICE: never a silent failure)', /engine\(\);[\s\S]*if \(state == 0\) \{[\s\S]*waiting\.add\(call\);\s*return;/.test(body(plugin, 'speak')) && /for \(PluginCall c : calls\) say\(c\);/.test(plugin))
    check('...and Stop answers a speak still waiting too', /for \(PluginCall c : calls\) answer\(c, false\);/.test(body(plugin, 'stop')))
    const manifest = strip(read('android/app/src/main/AndroidManifest.xml'))
    check('the manifest says the app talks to the phone\'s text-to-speech engine (Android 11+ needs it)', /<queries>[\s\S]*android\.intent\.action\.TTS_SERVICE[\s\S]*<\/queries>/.test(manifest))
    const main = strip(read('src/main.tsx'))
    check('main.tsx loads it in the phone app only, by a dynamic import', /if \(inPhoneApp\) void import\('\.\/lib\/native-speech'\)\.then\(m => m\.installPhoneSpeech\(\)\)/.test(main))

    // The web half, run.
    const calls: string[] = []
    let finishSpeak: ((done: boolean) => void) | null = null
    const fake = (available: boolean): SpeechPluginLike => ({
      available: async () => ({ available }),
      speak: (o) => { calls.push(`speak:${o.text}`); return new Promise(r => { finishSpeak = d => r({ done: d }) }) },
      stop: async () => { calls.push('stop'); finishSpeak?.(false) },
    })
    const win: Record<string, unknown> = {}
    check('a web view with no voice has no listen button before (sanity: deviceSynth finds nothing)', deviceSynth(win) === null)
    const installing = installNativeSpeech(win, fake(true))
    check('...and has one at once, before the phone has answered', deviceSynth(win) !== null)
    check('...and keeps it when the phone has an engine', (await installing) === true && deviceSynth(win) !== null)

    const reader = makeReadAloud(() => deviceSynth(win), t => new (win.SpeechSynthesisUtterance as typeof NativeUtterance)(t) as unknown as SpeechSynthesisUtterance)
    reader.toggle('m1', ' Squat first. ')
    check('the button reads the message with the phone\'s voice', calls.includes('speak:Squat first.') && reader.current() === 'm1', calls)
    finishSpeak!(true); await tick()
    check('...and shows it stopped when the phone has finished', reader.current() === null)
    calls.length = 0
    reader.toggle('m1', 'Squat first.')
    reader.toggle('m1', 'Squat first.')
    await tick()
    check('a second tap stops it, on the phone too', calls.includes('stop') && reader.current() === null, calls)
    calls.length = 0
    reader.toggle('m1', 'One'); reader.toggle('m2', 'Two')
    await tick()
    check('starting another stops the first, and the first finishing late does not stop the second', reader.current() === 'm2' && calls.join() === 'stop,speak:One,stop,speak:Two', calls)

    reader.stop(); calls.length = 0
    reader.toggle('m3', 'Three')
    finishSpeak!(false); await tick() // the phone stopped it itself (another app took the sound, an engine error)
    check('a reading the phone ends on its own shows stopped too', reader.current() === null)
    let errored = false
    const failing: SpeechPluginLike = { available: async () => ({ available: true }), speak: async () => { throw new Error('x') }, stop: async () => {} }
    const u = new NativeUtterance('x'); u.onerror = () => { errored = true }
    makeNativeSynth(failing).speak(u); await tick()
    check('a speak the phone could not do ends the reading (onerror), never a button left "playing"', errored)

    const mute: Record<string, unknown> = {}
    check('a phone with no engine shows no button', (await installNativeSpeech(mute, fake(false))) === false && deviceSynth(mute) === null)
    // S3 (the lead's review): read-aloud needs both halves; a web view with only one of them gets the phone's voice.
    const half: Record<string, unknown> = { speechSynthesis: { speak() {}, cancel() {} } }
    check('a web view with a speechSynthesis but no SpeechSynthesisUtterance gets the phone\'s voice', (await installNativeSpeech(half, fake(true))) === true && deviceSynth(half) !== null && typeof half.SpeechSynthesisUtterance === 'function')
    const halfOwn = { speak() {}, cancel() {} }
    const halfMute: Record<string, unknown> = { speechSynthesis: halfOwn }
    check('...and with no engine it is put back as it was', (await installNativeSpeech(halfMute, fake(false))) === false && halfMute.speechSynthesis === halfOwn && !('SpeechSynthesisUtterance' in halfMute))
    const own = { speak() {}, cancel() {} }
    const speaks: Record<string, unknown> = { speechSynthesis: own, SpeechSynthesisUtterance: function () {} }
    check('a web view that already speaks is left with its own voice', (await installNativeSpeech(speaks, fake(true))) === false && speaks.speechSynthesis === own)
    const nothing: Record<string, unknown> = {}
    check('no plugin (a browser), nothing is put in place', (await installNativeSpeech(nothing, null)) === false && deviceSynth(nothing) === null)
  }

  console.log('\n4. Every Android XML file is well-formed, so the phone and watch apps build (his device check, 29 Nov 2026)')
  {
    // A comment holding "--" (app_colors.xml named a CSS variable) stopped the phone app building on his machine; the
    // Android build is his, so a strict XML read here is the nearest check. sax comes with Capacitor's command line.
    const sax = createRequire(import.meta.url)('sax') as { parser: (strict: boolean) => { onerror: (e: Error) => void; write: (s: string) => { close: () => void }; resume: () => void } }
    const xmlErrors = (text: string): string[] => {
      const out: string[] = []
      const p = sax.parser(true)
      p.onerror = e => { out.push(String(e.message).split('\n')[0]); p.resume() }
      p.write(text).close()
      return out
    }
    check('the strict reader refuses "--" inside a comment (sanity: it can fail)', xmlErrors('<a><!-- x --b --></a>').length > 0 && xmlErrors('<a><!-- fine --></a>').length === 0)
    const files: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(join(ROOT, dir))) {
        const rel = `${dir}/${name}`
        if (/^(build|\.gradle|\.idea)$/.test(name)) continue
        if (statSync(join(ROOT, rel)).isDirectory()) walk(rel)
        else if (name.endsWith('.xml')) files.push(rel)
      }
    }
    walk('android')
    const bad = files.map(f => ({ f, e: xmlErrors(read(f)) })).filter(x => x.e.length > 0)
    check(`every Android XML file reads cleanly (${files.length} files)`, files.length > 20 && bad.length === 0, bad)
  }

  console.log('\n5. Signed out, or another account, on the phone: the watch keeps nothing of him (his device check and the lead\'s review, 29 Nov 2026)')
  {
    const calls: string[] = []
    let waiting: unknown[] = [{ type: 'hr' }]
    ;(globalThis as { __watchBridgeForTest?: unknown }).__watchBridgeForTest = {
      publishToday: async (json: string) => { calls.push(`today:${json}`) },
      publishAccount: async (json: string) => { calls.push(`account:${json}`) },
      drain: async () => { calls.push('drain'); const w = waiting; waiting = []; return w },
      onWaiting: async () => () => {},
      status: async () => ({ connected: true }),
    }
    const wb = await import('../src/lib/watch-bridge')
    await wb.publishToday('{"name":"Legs"}')
    calls.length = 0
    const sent = await wb.clearWatchOnSignOut(1234)
    const out = wb.signedOutJson(1234)
    check('the phone tells the watch on both roads, today\'s session and the account', sent === true && calls.includes(`today:${out}`) && calls.includes(`account:${out}`), calls)
    check('...after throwing away what the watch had sent and the app had not taken (never applied to the next person)', calls[0] === 'drain' && calls.length === 3, calls)
    calls.length = 0
    const again = await wb.publishToday('{"name":"Legs"}')
    check('the same plan sent after it goes through again (signing back in, the watch gets his plan back)', again === true && calls.length === 1, calls)

    // WHO IS SIGNED IN: a tag of the account, never the id; said once per account a launch; said again after a sign-out.
    const A = '6f1c2b0e-0000-4000-8000-00000000000a', B = '6f1c2b0e-0000-4000-8000-00000000000b'
    const ta = wb.watchAccountTag(A), tb = wb.watchAccountTag(B)
    check('the tag is stable, differs per account, and is not the account id', ta === wb.watchAccountTag(A) && ta !== tb && /^[0-9a-f]{16}$/.test(ta) && !ta.includes(A.slice(0, 8)), { ta, tb })
    calls.length = 0
    const told1 = await wb.tellWatchSignedIn(A, 50), told2 = await wb.tellWatchSignedIn(A, 60)
    check('a sign-in tells the watch, on the account road, once', told1 === true && told2 === false && calls.length === 1 && calls[0] === `account:${wb.signedInJson(ta, 50)}`, calls)
    await wb.clearWatchOnSignOut(70)
    calls.length = 0
    check('...and again after a sign-out, even for the same account', (await wb.tellWatchSignedIn(A, 80)) === true && calls.length === 1, calls)
    const mixed = [{ type: 'set', account: ta }, { type: 'set', account: tb }, { type: 'hr' }, null, 'x']
    const kept = wb.forThisAccount(mixed, A)
    check('the phone takes only events stamped with the account signed in now (another\'s, and an unstamped one, are dropped)', kept.length === 1 && (kept[0] as { account: string }).account === ta, kept)
    const bridge = strip(read('src/lib/watch-bridge.ts'))
    check('...and the drain goes through that filter, after the watch is told who is signed in', /await tellWatchSignedIn\(ctx\.profileId[,)][\s\S]{0,700}const events = forThisAccount\(raw, ctx\.profileId[,)]/.test(bridge) && /raw = await a\.peek\(\)[\s\S]{0,80}raw = await a\.drain\(\)/.test(bridge))
    ;(globalThis as { __watchBridgeForTest?: unknown }).__watchBridgeForTest = null
    check('in a browser (no watch link) it does nothing and says so', (await wb.clearWatchOnSignOut()) === false && (await wb.tellWatchSignedIn(B)) === false)
    delete (globalThis as { __watchBridgeForTest?: unknown }).__watchBridgeForTest

    const auth = strip(read('src/lib/auth.ts'))
    const signOut = auth.slice(auth.indexOf('export async function signOutOfThisPhone'), auth.indexOf('export async function signOutOfThisPhone') + 900)
    const cleared = signOut.indexOf('clearThisPhone()'), told = signOut.indexOf('await tellWatchSignedOut()'), refused = signOut.search(/if \(error\) \{[^}]*return \{ ok: false/)
    check('a sign-out that went through tells the watch, awaited, after this phone is cleared; a refused one does not', refused > 0 && cleared > refused && told > cleared, { refused, cleared, told })
    check('...told within 1.5 s at most, never failing the sign-out', /export async function tellWatchSignedOut\(waitMs = 1500\)[\s\S]*?clearWatchOnSignOut\(\)\)\.catch\(\(\) => false\)[\s\S]*?Promise\.race\(\[told, new Promise\(r => setTimeout\(r, waitMs\)\)\]\)/.test(auth))
    const sw = auth.slice(auth.indexOf('export async function switchAccountOnThisPhone'), auth.indexOf('export async function switchAccountOnThisPhone') + 300)
    check('switching account tells the watch too, before the app reloads', /clearThisPhone\(\)\s*await tellWatchSignedOut\(\)\s*reloadApp\(\)/.test(sw), sw)
    const acct = strip(read('src/components/AccountSection.tsx'))
    check('...and Profile\'s "sign in to another account" goes through it', /onSignedIn=\{\(\) => \{ void switchAccountOnThisPhone\(\) \}\}/.test(acct) && !/clearThisPhone\(\); reloadApp\(\)/.test(acct))
    const plugin = strip(read('android/app/src/main/java/uk/co/personaltrainerapp/WatchBridgePlugin.java'))
    check('the phone\'s plugin writes the account note on its own road', /public void publishAccount\(PluginCall call\) \{ publish\(call, "\/pt\/account"\); \}/.test(plugin) && /public void publishToday\(PluginCall call\) \{ publish\(call, "\/pt\/today"\); \}/.test(plugin))

    const W = 'android/wear/src/main/java/uk/co/personaltrainerapp/wear/'
    check('the watch listens on /pt/ (both roads)', /android:pathPrefix="\/pt\/"/.test(read('android/wear/src/main/AndroidManifest.xml')))
    const listener = strip(read(W + 'TodayListenerService.java'))
    const wipe = listener.indexOf('Protocol.signedOut(json)'), save = listener.indexOf('TodayStore.save(this, json)')
    check('the watch reads a note, on either road, before it would save it as a plan', wipe > 0 && save > wipe && /Protocol\.ACCOUNT_PATH\.equals\(path\)/.test(listener))
    const branch = listener.slice(wipe, save)
    check('...a sign-out wipes the plan, and ends a running workout only when nobody is signed in after it',
      /boolean nobody = PhoneLink\.onAccountNote\(this, json\);/.test(branch) && /if \(nobody && WorkoutService\.LIVE\.running\) \{[^}]*WorkoutService\.end\(this\); \}/.test(branch) && /TodayStore\.clearAll\(this\);(?:\s*TimerService\.resync\(\);)?\s*continue;/.test(branch), branch)
    check('...a sign-in note on the account road is taken, never saved as a plan', (() => { const b = listener.slice(listener.indexOf('if (!today) {'), listener.indexOf('TodayStore.save(this, json);')); return /PhoneLink\.onSignedInNote\(this, json\)/.test(b) && /continue;\s*\}\s*$/.test(b) && !/TodayStore\.save\(/.test(b) })())
    check('...and a plan alone no longer means someone is signed in', !/PhoneLink\.signedIn\(this\);\s*TodayStore\.save/.test(listener))
    const store = strip(read(W + 'TodayStore.java'))
    check('wiping the plan clears everything the watch kept for him, at once', /static void clearAll\(Context c\) \{ prefs\(c\)\.edit\(\)\.clear\(\)\.commit\(\); \}/.test(store))
    const link = strip(read(W + 'PhoneLink.java'))
    check('every event is stamped with the account, and nothing is kept (send says no) when nobody is signed in',
      /static boolean send\(Context c, JSONObject event, boolean kept\) \{\s*Context app = c\.getApplicationContext\(\);\s*String tag = account\(app\)\.tag;\s*if \(tag == null\) return false;/.test(link) && /event\.put\("account", WatchSync\.stampFor\(event\.optString\("account", null\), event\.optString\("type"\), event\.optString\("date", null\),\s*WatchSync\.stampOf\(today\), TodayStore\.dateOf\(today\), tag\)\);/.test(link))
    check('...and after a sign-out, what waited goes unless it is stamped with whoever is signed in now, or is one of his sets stamped with its own profile (W9)',
      /if \(Protocol\.signedOut\(json\)\) keepOnly\(app, next\.tag\);/.test(link) && /if \(WatchSync\.keepAfterSignOut\(o\.optString\("type"\), o\.optString\("account", null\), tag\)\) kept\.put\(raw\);/.test(link))
  }

  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.log(`${failures} failure(s)`); process.exit(1) }
  console.log('The phone app\'s Back, bars and voice are wired as his device test asked.')
}
main().catch(e => { console.error(e); process.exit(1) })
