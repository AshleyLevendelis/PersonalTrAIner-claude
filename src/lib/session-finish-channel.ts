// ---------------------------------------------------------------------------
// THE CHAT'S "FINISH SESSION", HANDED TO EXERCISE (tidy-up item 13, 4 Dec 2026). Its own tiny module so the Exercise tab
// reads the channel without loading the chat's sentence reader (session-request.ts) into first paint.
// ---------------------------------------------------------------------------
// --- The finish channel: kept until Exercise takes it (the tab may not be mounted yet), read once.
let finishAsked = false
const listeners = new Set<() => void>()
export function requestSessionFinish(): void { finishAsked = true; for (const l of listeners) l() }
export function takeSessionFinishRequest(): boolean { const v = finishAsked; finishAsked = false; return v }
export function onSessionFinishRequest(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn) } }
