import { useEffect } from 'react'

/**
 * A SCORE SAVED WITH NO SIGNAL IS SENT WHEN IT RETURNS (the audit of 22 Dec 2026: a hotel gym's score stayed on that phone
 * for ever, and only an opened score sheet ever read the table). When the app opens, a few seconds in so nothing on the
 * first screen waits for it, and each time the phone comes back online.
 */
export function useCircuitScoreSync(profileId: string | null | undefined): void {
  useEffect(() => {
    if (!profileId) return
    const go = () => { void import('@/lib/circuit-score').then(m => m.syncCircuitScores(profileId)).catch(() => { /* asked again when the signal returns */ }) }
    const t = window.setTimeout(go, 5000)
    window.addEventListener('online', go)
    return () => { window.clearTimeout(t); window.removeEventListener('online', go) }
  }, [profileId])
}
