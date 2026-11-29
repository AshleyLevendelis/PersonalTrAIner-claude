// ---------------------------------------------------------------------------
// THE LISTEN BUTTON ON ANDROID (his device test, 29 Nov 2026, W4). His ruling of 31 Oct 2026, "Option 1, add a
// listen button", reads a coach message with the phone's own voice through window.speechSynthesis (read-aloud.ts).
// The Android web view has none, so the button was never drawn in the phone app. This gives the web view a
// speechSynthesis made of the phone's own text-to-speech engine (android/.../SpeechPlugin.java), with the two calls
// read-aloud.ts makes (speak, cancel) and an utterance that calls onend or onerror, so the button, its one-at-a-time
// rule and its stop are the same code on every surface.
//
// Phone app only, loaded by a dynamic import from main.tsx. Never over a web view that already speaks (both
// speechSynthesis and SpeechSynthesisUtterance); a web view with only one of them gets the phone's voice.
// It is put in place at once (so a chat drawn straight after start has its buttons) and taken away again if the
// phone says it has no engine, so a phone that cannot speak shows no button from its next redraw.
// ---------------------------------------------------------------------------

/** The phone's speech plugin, as SpeechPlugin.java answers. */
export interface SpeechPluginLike {
  available(): Promise<{ available: boolean }>
  speak(o: { text: string }): Promise<{ done: boolean }>
  stop(): Promise<void>
}

type Handler = ((e: unknown) => void) | null

/** The utterance read-aloud.ts makes: its words, and what to call when they finish or fail. */
export class NativeUtterance {
  onend: Handler = null
  onerror: Handler = null
  constructor(public text: string) {}
}

/** A speechSynthesis over the phone's engine. */
export function makeNativeSynth(plugin: SpeechPluginLike) {
  return {
    speak(u: NativeUtterance) {
      plugin.speak({ text: String(u.text ?? '') })
        .then(r => { if (r?.done) u.onend?.({ type: 'end' }); else u.onerror?.({ type: 'error' }) })
        .catch(() => u.onerror?.({ type: 'error' }))
    },
    cancel() { plugin.stop().catch(() => {}) },
  }
}

type SpeechWindow = { speechSynthesis?: unknown; SpeechSynthesisUtterance?: unknown }

/**
 * Put the phone's voice where read-aloud.ts looks for one. Returns a promise of whether it stayed: false where the
 * web view already speaks (left alone), where there is no plugin, or where the phone has no engine (taken away again).
 */
export async function installNativeSpeech(win: SpeechWindow, plugin: SpeechPluginLike | null): Promise<boolean> {
  // read-aloud.ts needs BOTH: a web view with only one of them cannot speak, so it gets the phone's voice (S3).
  if (!plugin || (win.speechSynthesis && typeof win.SpeechSynthesisUtterance === 'function')) return false
  const before = { synth: win.speechSynthesis, utterance: win.SpeechSynthesisUtterance }
  const synth = makeNativeSynth(plugin)
  win.speechSynthesis = synth
  win.SpeechSynthesisUtterance = NativeUtterance
  let ok = false
  try { ok = !!(await plugin.available())?.available } catch { ok = false }
  if (!ok && win.speechSynthesis === synth) {
    // Put back exactly what was there (a half that cannot speak alone), or nothing.
    if (before.synth === undefined) delete win.speechSynthesis; else win.speechSynthesis = before.synth
    if (before.utterance === undefined) delete win.SpeechSynthesisUtterance; else win.SpeechSynthesisUtterance = before.utterance
  }
  return ok
}

/** The phone app's start: the plugin by its name, on Android only (an iPhone's web view already speaks). */
export async function installPhoneSpeech(): Promise<boolean> {
  const cap = (globalThis as { Capacitor?: { getPlatform?: () => string } }).Capacitor
  if (cap?.getPlatform?.() !== 'android') return false
  const { registerPlugin } = await import('@capacitor/core')
  return installNativeSpeech(window as unknown as SpeechWindow, registerPlugin<SpeechPluginLike>('Speech'))
}
