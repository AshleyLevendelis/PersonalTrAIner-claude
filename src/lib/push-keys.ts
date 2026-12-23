// Where this phone keeps what the server knows it by. A leaf, so the sign-in code can carry it over without the push code.
export const NATIVE_TOKEN_KEY = 'native-push-token-v1'
export const NATIVE_LINK_KEY = 'native-push-link-v1'
export const WEB_LINK_KEY = 'push-link-v1'
/** An address of this phone still to be given up after a sign-out (push-release.ts). It outlives clearThisPhone. */
export const FORGET_KEY = 'push-forget-v1'

/**
 * A PHONE SOMEBODY SIGNED OUT OF WITH NO SIGNAL still gets their messages until it gives up its address: tried on opening
 * and whenever the signal comes back (push-release.ts). main.tsx starts it.
 */
export function watchOwedPush(): void {
  const settle = () => {
    try { if (localStorage.getItem(FORGET_KEY)) void import('./push-release').then(m => m.settleOwedPush()).catch(() => {}) } catch { /* private window */ }
  }
  settle()
  window.addEventListener('online', settle)
}

/** The address the server reaches this phone at, or null when it never said yes (or it has been let go of). */
export function heldPushAddress(storage: Storage | null = typeof localStorage !== 'undefined' ? localStorage : null): string | null {
  try {
    const token = storage?.getItem(NATIVE_TOKEN_KEY)
    // "profile|address|timezone|day" (push-link.ts): the address of a browser never holds a bar.
    return token ? `fcm:${token}` : storage?.getItem(WEB_LINK_KEY)?.split('|')[1] || null
  } catch { return null }
}
