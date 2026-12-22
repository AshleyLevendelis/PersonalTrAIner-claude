import type * as React from 'react'
import { ArrowUpRight, ChevronRight, MessageCircle, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { tabHash } from '@/lib/app-route'
import { setChatPrefill } from '@/lib/chat-prefill-store'

// ---------------------------------------------------------------------------
// The Personal TrAIner's one line outside chat — design_handoff_app_polish
// (direction 1a). One of these sits at the top of Home, Nutrition and
// Exercise, and a compact one in the active-session rail. It never invents a
// sentence: the caller hands it a line from the existing adaptation-message /
// coach-tip / progression-payoff chain, and when there is nothing to say the
// caller renders nothing. Every colour is a token; the two tints are
// read from --role-ai-bg/-border/-text, which every theme defines. They were
// a color-mix over --role-ai plus a --role-ai-text in :root — one pale
// lilac for eight canvases, which measured 1.5:1 on paper.
// ---------------------------------------------------------------------------

export interface TrainerNudgeAction {
  label: string
  onClick: () => void | Promise<void>
  /** Muted styling for the "no" of a yes/no pair. */
  secondary?: boolean
  disabled?: boolean
}

export interface TrainerNudgeProps {
  /**
   * The line, as live data. Copy is never authored here.
   *
   * A node rather than a string because Home's nudge carries two lines when
   * both exist — the tip, then what is still outstanding today in warn
   * colour, which is the line the handoff removed from Home and said the
   * nudge would carry. One block, one voice, two sentences.
   */
  text: React.ReactNode
  /**
   * Inline text buttons under the line — the confirm/decline of an adaptation
   * message. Each hit target is 44px through .hit-slop-44 even though the
   * visible text is small.
   */
  actions?: TrainerNudgeAction[]
  /** Trailing chevron that opens the chat tab. */
  openChat?: boolean
  /**
   * Trailing chevron that calls this instead of going to chat. For a clamped
   * line, where the chevron has to lead to the rest of the sentence.
   * Ignored when `openChat` is set — one chevron, one destination.
   */
  onOpen?: () => void
  /** Active-session rail: tighter padding, smaller avatar and type, no border. */
  compact?: boolean
  /**
   * Cap the line at three rows. For the Exercise tab's week-note fallback,
   * which is a paragraph rather than a sentence and pushed the session
   * itself off the first screen. Only set it where the full text is still
   * reachable in place — here the week row's own chevron expands it.
   */
  clamp?: boolean
  className?: string
  'data-testid'?: string
  /**
   * What the line is about, after "TRAINER ·" in the label — "TRAINING",
   * "NUTRITION". Absent: the label says TRAINER alone. (Design handoff 2a,
   * 10 Oct 2026; the brief's "COACH" became TRAINER on her ruling that the
   * assistant is called Personal TrAIner everywhere on screen.)
   */
  tag?: string
  /** "Ask ↗" opens chat with this already typed for her. Without it, Ask opens chat empty. */
  askPrefill?: string
  /** Home's rotation: one dot per tip, the active one long. Tapping a dot jumps to it. */
  pager?: { count: number; index: number; onSelect: (i: number) => void }
  /** Tapping the line itself (Home: the next tip). */
  onTextTap?: () => void
  /** Fading between two lines (Home's rotation). */
  fading?: boolean
  /**
   * ONE LINE, "less is more" (her 30 Oct 2026 ruling, "Move things"): the sparkle, the line (two rows at
   * most) and one chevron to the chat. The tag stays for a screen reader; the dots go, and tapping the
   * line (a real button) moves to the next tip. Actions, when there are any, still sit under the line.
   */
  slim?: boolean
  /**
   * THE COACH LINE (tab polish handoff, 31 Oct 2026, Home 2c and Exercise 2a): no box. A mint chat avatar, the
   * "TRAINER" label (her 10 Oct ruling keeps the name on screen; the handoff's "COACH" is not used), the line, then
   * small outline chips under it. Rotation, Ask and actions behave exactly as in `slim`.
   */
  line?: boolean
  /** Chips under a `line` note: one that types a prompt into the chat, or one that opens a screen ("Add water"). */
  prompts?: TrainerNudgePrompt[]
}

export type TrainerNudgePrompt = { label: string; prefill: string; onClick?: undefined } | { label: string; onClick: () => void; prefill?: undefined }

/**
 * THE 2a NOTE (design handoff, 10 Oct 2026): a sparkle, "TRAINER · TAG",
 * "Ask ↗" and the dots on one row, the line under it at 13.5px. One
 * component for Home, Nutrition and Exercise, so the three cannot drift.
 */
export function TrainerNudge({ text, actions, openChat, onOpen, compact, clamp, className, tag, askPrefill, pager, onTextTap, fading, slim, line, prompts, ...rest }: TrainerNudgeProps) {
  const ask = () => {
    if (askPrefill) setChatPrefill(askPrefill)
    window.location.hash = tabHash('chat')
  }
  if (line) {
    const go = openChat ? ask : onOpen
    const send = (prefill: string) => { setChatPrefill(prefill); window.location.hash = tabHash('chat') }
    const lineText = <span className="transition-opacity duration-[250ms]" style={{ opacity: fading ? 0 : 1 }} data-nudge-text>{text}</span>
    return (
      <div role="note" aria-label="Personal TrAIner says" data-testid={rest['data-testid'] ?? 'trainer-nudge'} data-nudge-line className={cn('flex gap-3', className)}>
        <span aria-hidden className="glow-mint-box flex size-9 shrink-0 items-center justify-center rounded-full" style={{ background: 'linear-gradient(180deg, color-mix(in oklab, var(--primary) 84%, white), var(--primary-2))', color: 'var(--primary-foreground)' }}>
          <MessageCircle className="size-[18px]" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <span className="text-[0.625rem] font-semibold uppercase tracking-[.12em] text-primary-text" data-nudge-tag>
              Trainer<span className="sr-only">{tag ? ` · ${tag}` : ''}</span>
            </span>
            {go && (
              <button type="button" onClick={go} aria-label={openChat ? 'Ask the Personal TrAIner about this' : 'Read the rest of this'}
                className="hit-slop-44 ml-auto flex size-6 shrink-0 items-center justify-center bg-transparent p-0 text-muted-foreground" data-nudge-ask={openChat ? '' : undefined}>
                <ChevronRight size={16} aria-hidden />
              </button>
            )}
          </div>
          {onTextTap ? (
            <button type="button" onClick={onTextTap}
              aria-label={pager && pager.count > 1 ? `Tip ${pager.index + 1} of ${pager.count}. Next tip` : undefined}
              className={cn('bg-transparent p-0 text-left text-[0.9375rem] leading-[1.45] text-foreground', clamp && 'line-clamp-3')}>
              {lineText}
            </button>
          ) : (
            <div className={cn('text-[0.9375rem] leading-[1.45] text-foreground', clamp && 'line-clamp-3')}>{lineText}</div>
          )}
          {((actions && actions.length > 0) || (prompts && prompts.length > 0)) && (
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {actions?.map(a => (
                <button key={a.label} type="button" disabled={a.disabled} onClick={() => { void a.onClick() }}
                  className="min-h-[44px] rounded-full border px-4 text-[0.8125rem] font-semibold disabled:opacity-50"
                  style={{ borderColor: a.secondary ? 'var(--hairline)' : 'rgba(var(--glow-rgb), .45)', color: a.secondary ? 'var(--muted-foreground)' : 'var(--primary-text)' }}>
                  {a.label}
                </button>
              ))}
              {prompts?.map(p => (
                <button key={p.label} type="button" onClick={() => { if (p.onClick) p.onClick(); else send(p.prefill) }}
                  className="min-h-[44px] rounded-full border border-[color:var(--hairline)] px-4 text-[0.8125rem] font-medium text-foreground" data-nudge-prompt>
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    )
  }
  if (slim) {
    const go = openChat ? ask : onOpen
    const line = (
      <span className="line-clamp-2 transition-opacity duration-[250ms]" style={{ opacity: fading ? 0 : 1 }} data-nudge-text>{text}</span>
    )
    return (
      <div
        role="note"
        aria-label="Personal TrAIner says"
        data-testid={rest['data-testid'] ?? 'trainer-nudge'}
        data-nudge-slim
        className={cn('flex flex-col gap-1.5 rounded-[14px]', className)}
        style={{ padding: '10px 12px 10px 14px', background: 'var(--role-ai-bg)' }}
      >
        <div className="flex items-center gap-2.5">
          <Sparkles aria-hidden className="size-[15px] shrink-0" style={{ color: 'var(--role-ai-accent)' }} />
          <span className="sr-only" data-nudge-tag>{tag ? `Trainer · ${tag}` : 'Trainer'}</span>
          {onTextTap ? (
            <button
              type="button"
              onClick={onTextTap}
              aria-label={pager && pager.count > 1 ? `Tip ${pager.index + 1} of ${pager.count}. Next tip` : undefined}
              className="min-w-0 flex-1 bg-transparent p-0 text-left text-[0.875rem] leading-[1.4]"
              style={{ color: 'var(--role-ai-text)' }}
            >
              {line}
            </button>
          ) : (
            <div className="min-w-0 flex-1 text-[0.875rem] leading-[1.4]" style={{ color: 'var(--role-ai-text)' }}>{line}</div>
          )}
          {go && (
            <button
              type="button"
              onClick={go}
              aria-label={openChat ? 'Ask the Personal TrAIner about this' : 'Read the rest of this'}
              className="hit-slop-44 flex size-6 shrink-0 items-center justify-center bg-transparent p-0"
              style={{ color: 'var(--muted-foreground)' }}
              data-nudge-ask={openChat ? '' : undefined}
            >
              <ChevronRight size={16} aria-hidden />
            </button>
          )}
        </div>
        {actions && actions.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-[25px]">
            {actions.map(a => (
              <button
                key={a.label}
                type="button"
                disabled={a.disabled}
                onClick={() => { void a.onClick() }}
                className="hit-slop-44 bg-transparent p-0 text-[0.78125rem] font-semibold disabled:opacity-50"
                style={{ color: a.secondary ? 'var(--muted-foreground)' : 'var(--primary)' }}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }
  return (
    <div
      role="note"
      aria-label="Personal TrAIner says"
      data-testid={rest['data-testid'] ?? 'trainer-nudge'}
      className={cn('glow-bloom-once flex flex-col', compact ? 'gap-1 rounded-xl' : 'glow-violet-soft gap-1.5 rounded-[14px]', className)}
      style={{
        padding: compact ? '9px 12px' : '10px 14px',
        background: 'var(--role-ai-bg)',
        border: compact ? 'none' : '1px solid var(--role-ai-border)',
      }}
    >
      <div className="flex items-center gap-2">
        <Sparkles aria-hidden className="glow-violet size-[14px] shrink-0" style={{ color: 'var(--role-ai-accent)' }} />
        <span className="min-w-0 flex-1 truncate text-[0.65625rem] font-semibold uppercase tracking-[.16em]" style={{ color: 'var(--role-ai-label)' }} data-nudge-tag>
          {tag ? `Trainer · ${tag}` : 'Trainer'}
        </span>
        {openChat && (
          <button
            type="button"
            onClick={ask}
            aria-label="Ask the Personal TrAIner about this"
            className="hit-slop-44 flex shrink-0 items-center gap-0.5 bg-transparent p-0 text-[0.71875rem] font-semibold"
            style={{ color: 'var(--role-ai-text)' }}
            data-nudge-ask
          >
            Ask <ArrowUpRight className="size-3" aria-hidden />
          </button>
        )}
        {!openChat && onOpen && (
          <button
            type="button"
            aria-label="Read the rest of this"
            onClick={onOpen}
            className="hit-slop-44 -mr-1 flex shrink-0 items-center justify-center bg-transparent p-0"
            style={{ color: 'var(--muted-foreground)', width: 20, height: 20 }}
          >
            <ChevronRight size={14} />
          </button>
        )}
        {pager && pager.count > 1 && (
          // ONE BUTTON, NOT ONE PER DOT. Three 5px dots five pixels apart, each
          // with a 44px tap area, took each other's taps (verify:tap-targets
          // found two stolen). The dots say where you are; the one control
          // moves to the next tip, wrapping at the end.
          <button
            type="button"
            className="hit-slop-44 flex shrink-0 items-center gap-1 p-0"
            aria-label={`Tip ${pager.index + 1} of ${pager.count} — next tip`}
            onClick={() => pager.onSelect((pager.index + 1) % pager.count)}
            data-nudge-dots
          >
            {Array.from({ length: pager.count }, (_, i) => (
              <span
                key={i}
                aria-hidden
                data-nudge-dot={i === pager.index ? 'current' : undefined}
                className="h-[5px] rounded-full transition-[width] duration-300"
                style={{ width: i === pager.index ? 14 : 5, background: i === pager.index ? 'var(--role-ai-accent)' : 'color-mix(in srgb, var(--role-ai-accent) 30%, transparent)' }}
              />
            ))}
          </button>
        )}
      </div>
      <div
        className={cn('m-0 transition-opacity duration-[250ms]', clamp && 'line-clamp-3', onTextTap && 'cursor-pointer')}
        style={{ fontSize: compact ? '0.78125rem' : '0.84375rem', lineHeight: 1.45, color: 'var(--role-ai-text)', opacity: fading ? 0 : 1 }}
        onClick={onTextTap}
        data-nudge-text
      >
        {text}
      </div>
      {actions && actions.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {actions.map(a => (
            <button
              key={a.label}
              type="button"
              disabled={a.disabled}
              onClick={() => { void a.onClick() }}
              className="hit-slop-44 bg-transparent p-0 text-[0.78125rem] font-semibold disabled:opacity-50"
              style={{ color: a.secondary ? 'var(--muted-foreground)' : 'var(--primary)' }}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
