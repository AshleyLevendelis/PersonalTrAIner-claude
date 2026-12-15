# Smarter blocks, phase 1: hand-over (15 Dec 2026)

Branch `claude/p1-smart-blocks`, not merged. Plan: `docs/plans/smart-blocks.md`. BACKLOG has the decisions and basis.

## What exists
- `src/lib/smart-blocks.ts` reads and decides (block-end review, fatigue signs, missed sessions, one offer at a time).
- `src/lib/smart-blocks-apply.ts` changes the plan (repeat block, repeat week in place, lighter week, drop extras).
- `src/lib/smart-blocks-controller.ts` the ONE controller (trial, confirm, decline, Undo); `smart-blocks-facts.ts` the
  store reads; `smart-blocks-live.ts` what App hands it; `smart-blocks-lazy.ts` what App holds (the rest loads on ask).
- Screen: `components/exercise/SmartBlockOffer.tsx` on Exercise. Coach: `propose_block_decision` (chat-gemini courier,
  ChatAssistant build / confirm / undo).
- `layoff.ts returnSetsFactor` / `returnSets`: fewer sets for two weeks after 28+ days off. READER ONLY.

## Phase 2, next
1. Beginners skip the week-4 deload of blocks 1 and 3 (`exercise-plan.ts`, `isDeload = w === 4`). Week 4 as a loading
   week touches the w===2/w===3 load branches, the week-3 trackers and the deload floor check; run test:quality and
   report moved rules (deload-related rules will move; say they are not comparable).
2. Wire `returnSetsFactor` into today's card rows (TodayPanel's layoff read has only the LAST date; it needs the
   session dates of the last ~6 weeks) and into the coach's lift_doses, one reader.
3. Pass sleep (`sleep-nights.ts`) and resting heart rate (`heart-trends.ts recoveryFlag`) into `loadFacts` on the phone
   app.
4. A reactive lighter week in weeks 2-3 should make that block's own week-4 deload a loading week (or say why not).

## Proven and not
Proven by test (121 checks, 29/31 mutations + 1 equivalent) and in a real Chromium on the whole app (21 checks, 7/7
mutations). NOT proven: the real model calling the tool (needs the chat-gemini deploy and an exam case), any phone-app
signal.
