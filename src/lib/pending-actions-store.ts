// ---------------------------------------------------------------------------
// VISION-ARCHITECTURE.md §2.2/§2.3 — the pending_actions CRUD layer. Trimmed
// to what Part 1-3's actual scope needs (see the plan's judgment calls): no
// proposal_artifacts side table, no subject_key/suppressed_until, no origin
// column. DB-backed (not a pure in-memory object) because "client-owned"
// is about AUTHORITY — the client decides, the model doesn't — not about
// storage location. An in-memory object dies on reload, which breaks both
// the persisted 10-minute undo window and "confirmed exactly once even on
// retry," both explicitly required.
//
// This module is intentionally thin — no local-first queue like
// set-log-store/meal-store. A proposal card is inherently a short-lived,
// online interaction (the model just responded); there is no offline-first
// requirement for creating or claiming a proposal the way there is for
// logging a set mid-workout.
// ---------------------------------------------------------------------------

import { supabase } from './supabase'

export type PendingActionClass = 'plan_mutation' | 'append' | 'clarification'
export type PendingActionStatus =
  | 'pending' | 'claimed' | 'executing' | 'done' | 'partial' | 'failed' | 'stale' | 'declined' | 'expired'

export interface DiffRow {
  field: string
  before: string
  after: string
  note?: string
}

export interface ProposalDiff {
  rows: DiffRow[]
  /**
   * The coach's own sentence for the bubble above the card, written by the
   * builder that resolved the facts — for a move, the only code that knows
   * which day it lands on. Always a question: the write has not happened when
   * this is read. Optional, so older rows and kinds without one fall back to
   * the client's per-kind line (ChatAssistant's describeProposalClientSide).
   */
  lead?: string
  unchanged?: string[]
  implications?: { severity: 'info' | 'warn'; text: string }[]
  rationale?: string
  /** `labels` names an option's button when the scope word is not one the card already knows ('today', 'permanent'). */
  editable?: { field: string; options: string[]; labels?: Record<string, string> }[]
  /**
   * NEAREST THINGS THAT KEEP THE BAR, offered beside the change rather than
   * instead of it. Ashley's ruling, 12 Sep 2026: taking a food out of a meal
   * says what it costs AND offers 2-3 specific swaps, because on a phone the
   * alternative is typing a food name into a box. Declining is a first-class
   * outcome — these are an offer, never a correction.
   *
   * `prompt` is what tapping one asks for, in her words, so the same list
   * works on the card (send it as a message) and on the screen (open the
   * replace flow with it). Every entry here has already passed the same
   * verification the confirm will run — see meal-food-edit.ts.
   */
  alternatives?: { label: string; note: string; prompt: string }[]
  /** The words before the alternatives ("Or swap in" when unset, the food swaps' own). */
  alternativesLead?: string
  reversible?: boolean
}

export interface PendingActionRow {
  id: string
  profile_id: string
  message_id: string | null
  action_class: PendingActionClass
  kind: string
  status: PendingActionStatus
  scope_key: string
  preconditions: Record<string, unknown>
  payload: Record<string, unknown>
  payload_version: number
  pre_image: unknown | null
  diff: ProposalDiff
  edited_payload: Record<string, unknown> | null
  result: PendingActionReceipt | null
  client_id: string | null
  expires_at: string
  created_at: string
  claimed_at: string | null
  resolved_at: string | null
}

export interface PendingActionReceipt {
  landed: string[]
  /** A designed circuit (workout-designer.ts): what the receipt's Start sets the round timer to, and the name it logs under. */
  circuit?: { name: string; date: string; stations: number; rounds: number; workSeconds: number; restSeconds: number; scored?: { format: 'amrap' | 'emom' | 'fortime'; names: string[]; targets: string[]; blockMinutes: number }; names?: string[]; kg?: (number | null)[] }
  /** A repeating workout put in place of the plan's session on several days: each swap, so Undo puts every one back. */
  insteadOfAll?: unknown[]
  failed: { op: string; error: string }[]
  /** The scope the card was APPLIED with — the tapped button, which may differ from the offer's own (29 Oct 2026). */
  scope?: string
  /** What every plan week read once the card landed (offer-still-holds.ts), so Undo can tell a later change. */
  planAfter?: Record<string, string>
  /** The macro split as it was AT APPLY (not when the card was shown), so Undo puts back what Apply replaced. */
  splitBefore?: Record<string, unknown>
  /** A whole logged session deleted (session-delete.ts): what it took, so Undo writes back exactly that. */
  deletedSession?: unknown
  /** A meal marked as eating out: the dish it showed before, so Undo puts THAT back (eating-out.ts). */
  previousMeal?: string | null
  /** A circuit score the coach's card saved or changed (circuit scoring): its id, and what it said before, for the Undo. */
  scoreSaved?: { id: string; before?: import('./circuit-score').CircuitScoreRecord | null }
  /** A meal logged from the chat: the event it wrote, so its receipt's Undo voids exactly that one (Batch 2 item 1). */
  mealEventId?: string
  /** A move between two meals of a day: each meal's pick before it (null: none, the day's own choice), for Undo. */
  previousPicks?: Record<string, string | null>
  /** A fat-loss change (fat-loss-trend.ts): what it wrote and what it replaced, for Undo. */
  fatLossRecord?: import('./fat-loss-trend').FatLossUndoRecord
}

const PENDING_WINDOW_MINUTES = 10

/**
 * Has this offer's window gone? ON THE REAL CLOCK, deliberately — the 24 Sep
 * 2026 lesson: a window about elapsed time is measured on the clock that
 * elapses, never the app's dev clock, which an override moves by days.
 * `expiresAt` is the row's own value; unknown means "not known to have
 * passed", so a card is never greyed out on a guess.
 */
export function pendingWindowPassed(expiresAt: string | null | undefined, nowMs: number = Date.now()): boolean {
  if (!expiresAt) return false
  const at = Date.parse(expiresAt)
  return Number.isFinite(at) && nowMs >= at
}

function generateClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export interface CreatePendingActionInput {
  profileId: string
  messageId?: string | null
  actionClass: PendingActionClass
  kind: string
  scopeKey: string
  preconditions: Record<string, unknown>
  payload: Record<string, unknown>
  preImage?: unknown
  diff: ProposalDiff
}

/**
 * Inserts a new pending_actions row. The partial unique index on
 * (profile_id, scope_key) WHERE status IN (pending,claimed,executing) means
 * a retried identical model call collides here — this function surfaces
 * that as returning the EXISTING open row instead of throwing, so a retry
 * never produces a duplicate card.
 */
export async function createPendingAction(input: CreatePendingActionInput): Promise<PendingActionRow & { supersededId?: string }> {
  // pre_image is mandatory only for kinds whose undo actually restores a
  // snapshot (propose_exercise_swap restores the mesocycle via
  // saveMesocycle/saveMesocycleWeek). propose_meal_swap's "undo" is just
  // flipping manualMealPicks back client-side — no DB write to reverse, so
  // no snapshot to capture. Keying this off `kind` rather than the whole
  // 'plan_mutation' class avoids the earlier version wrongly demanding a
  // mesocycle-shaped pre_image from every propose_* kind.
  const kindsRequiringPreImage = ['propose_exercise_swap', 'propose_exercise_add', 'propose_exercise_remove', 'propose_exercise_reorder', 'propose_injury_adaptation', 'propose_equipment_adaptation', 'propose_volume_change', 'propose_session_shorten', 'propose_session_length', 'propose_running_goal', 'propose_schedule_change', 'propose_style_change', 'propose_goal_change', 'propose_concurrent_activity']
  if (kindsRequiringPreImage.includes(input.kind) && input.preImage === undefined) {
    throw new Error(`createPendingAction: pre_image is required for ${input.kind}`)
  }

  const expiresAt = new Date(Date.now() + PENDING_WINDOW_MINUTES * 60_000).toISOString()
  const insert = () => supabase
    .from('pending_actions')
    .insert({
      profile_id: input.profileId,
      message_id: input.messageId ?? null,
      action_class: input.actionClass,
      kind: input.kind,
      status: 'pending',
      scope_key: input.scopeKey,
      preconditions: input.preconditions,
      payload: input.payload,
      pre_image: input.preImage ?? null,
      diff: input.diff,
      client_id: generateClientId(),
      expires_at: expiresAt,
    })
    .select()
    .single()
  const { data, error } = await insert()

  if (!error) return data as PendingActionRow

  // 23505 = unique_violation on the open-scope_key index: a proposal for the same thing is already open.
  if (error.code === '23505') {
    const existing = await getOpenPendingActionForScope(input.profileId, input.scopeKey)
    if (existing) {
      // THE SAME OFFER (a retried model call): return that row, so a retry never makes a second card.
      if (samePayload(existing.payload, input.payload) || existing.status !== 'pending') return existing
      // A DIFFERENT OFFER FOR THE SAME THING ("not that one, something else") REPLACES the open one (QA walk N1,
      // 8 Nov 2026). It returned the open row, so the new card showed the OLD offer again, under the coach's new words,
      // and the old card kept its buttons. The old one is marked stale (its card says so at the tap, and the chat
      // greys it at once), and the new one is written.
      await supabase.from('pending_actions').update({ status: 'stale' }).eq('id', existing.id).eq('status', 'pending')
      const again = await insert()
      if (!again.error) return { ...(again.data as PendingActionRow), supersededId: existing.id }
      throw again.error
    }
  }
  throw error
}

/** Two payloads that say the same thing, however their keys were ordered. */
function samePayload(a: unknown, b: unknown): boolean {
  const canon = (v: unknown): string => Array.isArray(v)
    ? `[${v.map(canon).join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined).sort(([x], [y]) => x.localeCompare(y)).map(([k, x]) => `${JSON.stringify(k)}:${canon(x)}`).join(',')}}`
      : JSON.stringify(v ?? null)
  return canon(a) === canon(b)
}

async function getOpenPendingActionForScope(profileId: string, scopeKey: string): Promise<PendingActionRow | null> {
  const { data } = await supabase
    .from('pending_actions')
    .select('*')
    .eq('profile_id', profileId)
    .eq('scope_key', scopeKey)
    .in('status', ['pending', 'claimed', 'executing'])
    .maybeSingle()
  return (data as PendingActionRow | null) ?? null
}

/** The row, or null when there is none. A FAILED read throws (8 Nov 2026): it was null, so an Undo tapped with no
 * signal said "can't be undone" and threw its button away for good. */
export async function getPendingAction(id: string): Promise<PendingActionRow | null> {
  const { data, error } = await supabase.from('pending_actions').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return (data as PendingActionRow | null) ?? null
}

/**
 * `expired` is deliberately separate from `already_resolved` even though both
 * mean "this can't be applied now". They are different things to say to a
 * user — one is "you took too long", the other is "you already answered
 * this" — and collapsing them was half of why the Confirm button did nothing:
 * the caller had one branch for `stale` and no branch for anything else, so
 * every other outcome fell through to a bare `return` and the card kept
 * offering a button that could never work. See test:proposal-expiry.
 */
export type ClaimResult = { outcome: 'claimed'; row: PendingActionRow } | { outcome: 'stale' | 'not_found' | 'already_resolved' | 'expired' | 'unreachable' }

/**
 * The confirm-exactly-once gate. A double-tap or a retried confirm both
 * call this; only the FIRST call whose row is still `pending` transitions
 * it to `claimed` (the conditional UPDATE below is the atomicity — a
 * second concurrent call's UPDATE matches zero rows and falls through to
 * `already_resolved`). `checkPreconditions` re-verifies the fingerprint
 * captured at proposal time against the live plan; a mismatch marks the
 * row `stale` instead of claiming it.
 */
export async function claimPendingAction(
  id: string,
  checkPreconditions: (preconditions: Record<string, unknown>, row: PendingActionRow) => Promise<boolean>,
): Promise<ClaimResult> {
  // A READ THAT COULD NOT REACH THE SERVER IS NOT A MISSING OFFER (27 Oct 2026). It was read as "not found", and the
  // card said "This one's timed out" and lost its button, on a phone that had merely lost its connection.
  const { data: found, error: readError } = await supabase.from('pending_actions').select('*').eq('id', id).maybeSingle()
  if (readError) return { outcome: 'unreachable' }
  const row = (found as PendingActionRow | null) ?? null
  if (!row) return { outcome: 'not_found' }
  if (row.status === 'expired' || (row.status === 'pending' && new Date(row.expires_at) < new Date())) {
    await supabase.from('pending_actions').update({ status: 'expired' }).eq('id', id).eq('status', 'pending')
    return { outcome: 'expired' }
  }
  if (row.status !== 'pending') return { outcome: 'already_resolved' }

  const preconditionsOk = await checkPreconditions(row.preconditions, row)
  if (!preconditionsOk) {
    await supabase.from('pending_actions').update({ status: 'stale' }).eq('id', id).eq('status', 'pending')
    return { outcome: 'stale' }
  }

  const { data, error } = await supabase
    .from('pending_actions')
    .update({ status: 'claimed', claimed_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'pending') // atomicity: only the first caller to still see 'pending' wins
    .select()
    .maybeSingle()

  // The same for the claim itself: a failed write is not somebody else's tap.
  if (error) return { outcome: 'unreachable' }
  if (!data) return { outcome: 'already_resolved' }
  return { outcome: 'claimed', row: data as PendingActionRow }
}

/**
 * IS THE OFFER STILL GOOD AFTER THIS OUTCOME? Only for a plan-only change (PLAN_ONLY_KINDS) where nothing landed and
 * every failure is the write itself (`save`): the caller then checks the saved plan is as it was, and the same tap
 * can work a moment later. A refusal ("Friday already has a session on it")
 * would fail the same way again, and a part-saved change must not be applied twice, so both keep their receipt.
 */
export function offerSurvivesFailedSave(kind: string, receipt: Pick<PendingActionReceipt, 'landed' | 'failed'>): boolean {
  return PLAN_ONLY_KINDS.has(kind) && receipt.landed.length === 0 && receipt.failed.length > 0 && receipt.failed.every(f => f.op === 'save')
}

/**
 * The offers whose Apply writes plan weeks and nothing else, so "is the saved plan as it was?" answers "did anything
 * change?". A change that also writes a setting (days, style, goal, session length, another sport, an injury) can be
 * half saved with the plan untouched, and keeps its receipt.
 */
const PLAN_ONLY_KINDS: ReadonlySet<string> = new Set([
  'propose_exercise_swap', 'propose_exercise_add', 'propose_exercise_remove', 'propose_exercise_reorder',
  'propose_session_shorten', 'propose_session_rebuild', 'propose_cardio_session', 'propose_volume_change',
])

export async function markExecuting(id: string): Promise<void> {
  await supabase.from('pending_actions').update({ status: 'executing' }).eq('id', id)
}

export async function resolvePendingAction(
  id: string,
  status: 'done' | 'partial' | 'failed',
  receipt: PendingActionReceipt,
): Promise<void> {
  await supabase
    .from('pending_actions')
    .update({ status, result: receipt, resolved_at: new Date().toISOString() })
    .eq('id', id)
}

export async function declinePendingAction(id: string): Promise<void> {
  await supabase.from('pending_actions').update({ status: 'declined', resolved_at: new Date().toISOString() }).eq('id', id)
}

/**
 * Called after ANY tap-driven mutation (SwapDialog confirm, ban button) on
 * the same target, per §2.3: "sweep pending proposals on the same target
 * and mark them stale immediately — so the user never taps Confirm on a
 * card invalidated by their own tap a second earlier."
 */
export async function sweepStaleForTarget(profileId: string, scopeKeyPrefix: string): Promise<void> {
  await supabase
    .from('pending_actions')
    .update({ status: 'stale' })
    .eq('profile_id', profileId)
    .in('status', ['pending', 'claimed'])
    .like('scope_key', `${scopeKeyPrefix}%`)
}

/** Lazy sweep — call on chat mount / load, not on a timer (no scheduled-job infra exists yet, per the vision doc's §7.4 gap). */
export async function expireOldPendingActions(profileId: string): Promise<void> {
  await supabase
    .from('pending_actions')
    .update({ status: 'expired' })
    .eq('profile_id', profileId)
    .eq('status', 'pending')
    .lt('expires_at', new Date().toISOString())
}

/** Whether the post-confirm [Undo] window is still open — resolved_at + 10min, no separate column needed. */
/** When a receipt's Undo stops working, so the card can take its button away on time rather than at its next re-render (run 7, M53). */
export function undoWindowEndsAt(resolvedAt: string | null | undefined): number | undefined {
  if (!resolvedAt) return undefined
  const t = new Date(resolvedAt).getTime()
  return Number.isFinite(t) ? t + PENDING_WINDOW_MINUTES * 60_000 : undefined
}

export function isWithinUndoWindow(resolvedAt: string | null): boolean {
  if (!resolvedAt) return false
  return Date.now() - new Date(resolvedAt).getTime() < PENDING_WINDOW_MINUTES * 60_000
}
