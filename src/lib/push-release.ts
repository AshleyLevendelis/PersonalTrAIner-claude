// ---------------------------------------------------------------------------
// THIS PHONE LEAVES WITH THE LOGIN (the phone tester, 23 Dec 2026). Signing out forgot everything on the phone except the
// one thing the server holds about it: its row among the phones that said yes. So whoever signed in next on it went on
// getting the first person's reminders and coach replies, by name.
//
// THE ROW GOES BEFORE THE LOGIN DOES, because only its owner may delete it, and never for more than a moment: a sign-out is
// not held up by a slow server. What could not be removed is OWED (auth.ts clearThisPhone keeps the address of this phone
// under FORGET_KEY through the clearing), and settled the next time the app is open with a signal, with nobody's login
// needed: the phone gives up that address for good. Firebase hands it a new one; a browser drops its subscription. The
// server then hears "gone" for the old one the next time it sends, and takes the row off itself (_shared/push.ts).
//
// Signed in again as the same person, the row is his own and he can see it: the phone keeps it, and stays on.
// ---------------------------------------------------------------------------
import { supabase } from './supabase'
import { FORGET_KEY, NATIVE_TOKEN_KEY, NATIVE_LINK_KEY, heldPushAddress } from './push-keys'

const get = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const put = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* private window */ } }
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
const isNative = (address: string) => address.startsWith('fcm:')

export interface ReleasedPhone { /** The login stayed after all (a refused sign-out, a wrong password): the phone goes back on. */ putBack: () => Promise<void> }

/** Takes this phone's row off the server, while its owner is still signed in. Never throws; gives up after `waitMs`. */
export async function releaseThisPhone(waitMs = 1500): Promise<ReleasedPhone> {
  const address = heldPushAddress()
  if (!address) return { putBack: async () => {} }
  const memos = [NATIVE_TOKEN_KEY, NATIVE_LINK_KEY].map(k => [k, get(k)] as const)
  let row: Record<string, unknown> | null = null
  const gone = (async () => {
    const { data, error } = await supabase.from('push_subscriptions').delete().eq('endpoint', address).select()
    if (error) return false
    row = ((data ?? []) as Record<string, unknown>[])[0] ?? null
    return true
  })().catch(() => false)
  // Gone in time: this phone's token owes nothing. (A browser's subscription is its own and still has to be dropped, so
  // its memo stays for clearThisPhone to carry over.)
  if (await Promise.race([gone, wait(waitMs).then(() => false)])) for (const [k] of memos) put(k, null)
  return {
    putBack: async () => {
      if (!(await gone)) return
      if (row) await supabase.from('push_subscriptions').insert(row)
      for (const [k, v] of memos) put(k, v)
    },
  }
}

export type OwedOutcome = 'none' | 'kept' | 'forgotten' | 'owed'
let settling: Promise<OwedOutcome> | null = null

/** What a sign-out could not finish, finished. Safe to call at any time; one at a time. */
export function settleOwedPush(): Promise<OwedOutcome> {
  settling ??= settle().catch(() => 'owed' as const).finally(() => { settling = null })
  return settling
}

async function settle(): Promise<OwedOutcome> {
  const address = get(FORGET_KEY)
  if (!address) return 'none'
  const { data, error } = await supabase.from('push_subscriptions').select('*').eq('endpoint', address)
  if (error) return 'owed'
  // Only its owner can read a row: signed in as the same person, the phone is still his.
  if (((data ?? []) as unknown[]).length > 0) {
    if (isNative(address)) put(NATIVE_TOKEN_KEY, address.slice(4))
    put(FORGET_KEY, null)
    return 'kept'
  }
  if (!(await (isNative(address) ? giveUpToken(address.slice(4)) : dropSubscription(address)))) return 'owed'
  put(FORGET_KEY, null)
  return 'forgotten'
}

/** Firebase forgets this token. The plugin answers before it has, so the phone's token is read until it is another one. */
async function giveUpToken(token: string): Promise<boolean> {
  const a = await (await import('./native-push')).nativePushAdapter()
  if (!a) return false
  await a.unregister()
  for (const ms of [0, 1000, 3000, 8000]) {
    await wait(ms)
    const now = await a.register().catch(() => null)
    if (now && now !== token) return true
  }
  return false
}

async function dropSubscription(address: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return true
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()
  return !sub || sub.endpoint !== address || await sub.unsubscribe()
}
