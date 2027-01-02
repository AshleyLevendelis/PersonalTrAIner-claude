// ---------------------------------------------------------------------------
// The offline shell — audit §9.1.
//
// WHAT THIS FIXES. Everything this app writes is local-first: sets, water,
// grocery items and cardio logs all queue locally and sync with retries, so a
// dropped connection mid-session loses nothing. All of which only helps if
// the app is ALREADY OPEN. Opening it with no signal gave the browser's own
// error page, because nothing was cached — the careful offline write path had
// no offline read path in front of it.
//
// WHAT THIS DELIBERATELY IS NOT. Not a hand-written precache list. Vite hashes
// asset filenames at build time, so one would be wrong by the next build.
// Instead:
//
//   - Navigations are NETWORK-FIRST, falling back to the cached shell. Online,
//     you always get the current index.html, so a deploy is never masked by a
//     stale document pointing at asset URLs that no longer exist. Offline, you
//     get the app instead of a browser error.
//   - Same-origin GET assets are STALE-WHILE-REVALIDATE. Hashed filenames make
//     this safe: a given URL's bytes never change, so serving the cached copy
//     while refreshing in the background can't serve stale code.
//
//   - THE WHOLE APP IS SAVED TO THE PHONE IN THE BACKGROUND (10 Nov 2026).
//     Ashley, from a gym with no Wi-Fi: "Something went wrong on this
//     screen", mid-workout. Caching on fetch saved only the screens already
//     opened, so a sheet never opened at home did not exist in the gym. The
//     build now writes the list of its own files (/asset-manifest.json,
//     vite-asset-manifest.ts) and the page asks for them once it is idle
//     ("warm-assets"). Files of versions no longer listed are removed, or the
//     cache would grow by a whole app with every release.
//
// WHAT IT MUST NEVER TOUCH. Anything cross-origin, and anything that isn't a
// GET. That means every Supabase call — the profile, the logs, the coach —
// goes straight to the network, always. Caching an API response here would
// put a second, invisible copy of the user's data one layer below the stores
// that were carefully built to own it, and a stale plan is worse than no
// plan.
// ---------------------------------------------------------------------------

// Bumping this evicts everything from the previous version on activate.
const VERSION = 'v1'
const SHELL_CACHE = `shell-${VERSION}`
const ASSET_CACHE = `assets-${VERSION}`
const SHELL_URL = '/index.html'

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then(cache => cache.add(new Request(SHELL_URL, { cache: 'reload' })))
      // A failed install must not wedge the app in a "registering forever"
      // state — without this the whole worker is discarded and the site works
      // exactly as it did before, which is the correct failure mode.
      .catch(() => {})
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        // The exercise clips are the app's own to look after (src/lib/exercise-demos.ts): an update never loses them.
        keys.filter(k => k !== SHELL_CACHE && k !== ASSET_CACHE && !k.startsWith('exercise-demos-')).map(k => caches.delete(k)),
      ))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', event => {
  // Lets the page trigger an immediate takeover after an update is found,
  // rather than waiting for every tab to close.
  if (event.data === 'skip-waiting') self.skipWaiting()
  // The page is up and idle: save every file of this version to the phone.
  if (event.data === 'warm-assets') event.waitUntil(warmAssets())
})

const ASSET_MANIFEST_URL = '/asset-manifest.json'
const WARM_AT_ONCE = 4
let warming = null

/**
 * Fetch every file the build lists that the phone does not hold yet, then
 * drop the files of versions the list no longer names. One run at a time. Any
 * failure simply stops: the next open asks again, and what was saved stays.
 */
function warmAssets() {
  if (warming) return warming
  warming = (async () => {
    let files
    try {
      const response = await fetch(ASSET_MANIFEST_URL, { cache: 'no-store' })
      if (!response.ok) return
      files = (await response.json()).files
    } catch { return }
    if (!Array.isArray(files) || files.length === 0) return
    const wanted = new Set(files.filter(f => typeof f === 'string' && f.startsWith('/')))
    const cache = await caches.open(ASSET_CACHE)
    const queue = [...wanted]
    let failed = false
    const worker = async () => {
      while (queue.length > 0 && !failed) {
        const path = queue.shift()
        try {
          if (await cache.match(path)) continue
          const response = await fetch(path)
          // A real file only. An HTML page answering for a missing script,
          // saved here, would be served back as that script for ever.
          const type = response.headers.get('content-type') || ''
          if (response.ok && response.type === 'basic' && !/text\/html/i.test(type)) await cache.put(path, response)
        } catch { failed = true }
      }
    }
    await Promise.all(Array.from({ length: WARM_AT_ONCE }, worker))
    // ONLY ONCE EVERYTHING LISTED IS HELD are older versions' files removed:
    // a half-saved new version must not cost the old one that still works.
    // (One test, of what is held. A separate "did a fetch fail" test stood
    // here too and could be deleted without changing any outcome.)
    for (const path of wanted) { if (!(await cache.match(path))) return }
    for (const request of await cache.keys()) {
      const { pathname } = new URL(request.url)
      if (pathname.startsWith('/assets/') && !wanted.has(pathname)) await cache.delete(request)
    }
  })().finally(() => { warming = null })
  return warming
}

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return // Supabase, fonts, anything else: untouched

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          const copy = response.clone()
          void caches.open(SHELL_CACHE).then(c => c.put(SHELL_URL, copy))
          return response
        })
        .catch(async () => (await caches.match(SHELL_URL)) ?? Response.error()),
    )
    return
  }

  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request)
        .then(response => {
          // Only cache a real success. An opaque or errored response cached
          // here would be served back indefinitely as if it were the asset.
          if (response.ok && response.type === 'basic') {
            const copy = response.clone()
            void caches.open(ASSET_CACHE).then(c => c.put(request, copy))
          }
          return response
        })
        .catch(() => cached ?? Response.error())
      return cached ?? network
    }),
  )
})

// ---------------------------------------------------------------------------
// THE COACH TEXTS YOU — docs/plans/the-coach-can-reach-you.md.
//
// Two functions send one encrypted JSON message:
//   { title, body, moment, url, messageId }
// coach-reach-out for a reminder, chat-gemini for a REPLY when she has left the
// app. Since 6 Nov 2026 (her "like a WhatsApp notification") the words are a
// message in the chat too: the title is the coach's name ("Trainer"), the body
// is the very message, and a tap opens the chat where it sits at the bottom.
// Nothing here writes any words.
//
// ALREADY LOOKING: when a window of the app is visible and focused she is in
// it, so nothing pops up over her own screen; the window is told a message
// arrived and draws it.
//
// One tag per kind: a newer reminder replaces an unread reminder, and a newer
// reply replaces an unread reply but buzzes again ("renotify"), the way a
// messaging app updates one conversation.
// ---------------------------------------------------------------------------
const CHAT_URL = '/#/tab/chat'

async function appWindows() {
  const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  return all.filter(w => { try { return new URL(w.url).origin === self.location.origin } catch { return false } })
}

function tellWindows(windows, messageId, tapped) {
  for (const w of windows) { try { w.postMessage({ type: 'coach-message', messageId: messageId || null, ...(tapped ? { tapped: true } : {}) }) } catch { /* gone */ } }
}

self.addEventListener('push', event => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { data = {} }
  // A push with no words is not shown. The server never sends one; if one
  // ever arrives the browser may put up its own generic notice, which is
  // still better than a notification in words nobody wrote.
  if (!data || typeof data.body !== 'string' || !data.body) return
  event.waitUntil((async () => {
    const windows = await appWindows()
    tellWindows(windows, data.messageId)
    if (windows.some(w => w.visibilityState === 'visible' && w.focused)) return
    const reply = data.moment === 'coach_reply'
    await self.registration.showNotification(data.title || 'Trainer', {
      body: data.body,
      tag: reply ? 'coach-chat' : 'coach',
      renotify: reply,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      // ONLY EVER A TAB OF THIS APP: anything else falls back to the chat
      // rather than becoming a link out.
      data: { url: typeof data.url === 'string' && /^\/#\/tab\/[a-z]+$/.test(data.url) ? data.url : CHAT_URL, moment: data.moment || null, messageId: data.messageId || null },
    })
  })())
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const d = event.notification.data || {}
  const target = d.url || CHAT_URL
  event.waitUntil((async () => {
    const windows = await appWindows()
    for (const w of windows) {
      await w.focus()
      if ('navigate' in w) await w.navigate(target).catch(() => {})
      // The window was open in the background: tell it to read the chat again,
      // so the message she tapped is there when it comes forward.
      // A tap is an answer (22 Dec 2026): the app marks the message tapped.
      tellWindows([w], d.messageId, true)
      return
    }
    // A cold start has nobody to tell yet, so the message rides on the address (notification-tap.ts).
    await self.clients.openWindow(d.messageId ? target.replace('/#', `/?coach_tap=${encodeURIComponent(d.messageId)}#`) : target)
  })())
})
