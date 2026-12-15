// ---------------------------------------------------------------------------
// THE PHONE'S RECOVERY SIGNALS, read once for both coaching phases (smart blocks' lighter week, the readiness check-in).
// Phase 1's hand-over item 3: its facts never carried sleep or resting heart rate. Each is the existing reader's own
// verdict (heart-trends.ts recoveryFlag via readHeartPicture; sleep-nights.ts's flag via readSleepPicture, phone app and
// its switch only). A signal not read is ABSENT, never false: an absent signal never counts toward anything.
// ---------------------------------------------------------------------------

export interface RecoverySignals {
  restingHrRaised?: boolean
  shortSleepRun?: boolean
}

export async function readRecoverySignals(profileId: string, today: string, now: Date): Promise<RecoverySignals> {
  const out: RecoverySignals = {}
  try {
    const { readHeartPicture } = await import('./health-heart')
    const heart = await readHeartPicture(profileId, today)
    // readHeartPicture answers an empty picture on a failed read: no flag is "not raised" only when it read rows.
    if (heart.resting || heart.recovery) out.restingHrRaised = !!heart.recovery
  } catch { /* not read */ }
  try {
    const { readSleepPicture } = await import('./health-sleep')
    const sleep = await readSleepPicture(today, now)
    if (sleep && sleep.usual != null) out.shortSleepRun = !!sleep.flag
  } catch { /* not read */ }
  return out
}
