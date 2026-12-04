# Screen sweep: Coach chat (screen half), coach tools' screen counterparts, the tour (117 items; fake-DB path)

A Sonnet sweeper tried about 75 of 117 items: 20 chat controls, all 22 tour stops with Skip/Back/Finish, and about 33
coach tools' screen counterparts; offers were tested with a mocked swap proposal (the model is down). No page errors.
Screenshots: shots-chat/.

- S1 (known, seen again) — CMD-chest: "I have chest pain" with the coach unreachable gets only the error line; no
  app-side safety answer. (Its wording "check your connection" is right HERE: the sweep cut the network; with the real
  outage the app said "AI service temporarily unavailable".)
- S2 — CHT-stale-1: a 24-message chat opens scrolled to the OLDEST message (scrollTop 0 of 2734) and stays there; the
  person must tap "Jump to latest" to see today's question. Seen in repeat runs of ?chat-stale-offer; a 3-message chat
  opens at the bottom.
- S2 — CMD-stopwatch/lap/2min/round: with the coach down, "start a stopwatch", "start a lap timer", "start a round
  timer" and "set a timer for 2 minutes" are not understood by the app (only "start a NN second timer" is); add "rest
  timer" (layer 3). His 4 Dec ruling is that the app starts timers itself.
- S3 — chat-initial: three starter chips on a new chat ("Talk me through today / Swap an exercise / There's a food I
  won't eat"); the inventory lists four others (stale inventory or changed design: to confirm).
- S3 — CHT-002-cleared2: after Clear chat, "Jump to latest" is drawn over a chat that fits the screen.
- S3 — CHT-010-debug: long-pressing the mic shows "VOICE DEBUG TRACE — HOLD MIC TO TURN OFF / Copy / Clear" to anyone.
- S3 — the Listen button's label did not change in headless Chromium (unverifiable here, not confirmed broken).
- S3 / parity — profile-Schedule: "Other training: None yet — tell your Personal TrAIner in chat": no screen control
  adds another sport, so with the coach down it is a dead end. Profile > Remembers reads and removes but cannot add.
- S3 — Profile > Style & recovery shows "Daily steps steps" with an empty value.
- S3 (screen-reader) — the tour's exercise-menu stop: with the menu open its Next is hidden from the accessibility tree.
- Fine: clear and Undo, quick replies, composer, photo attach/remove, swipe and hold to reply, report a reply, retry,
  the offer's Just today / Whole block / Keep / Not now / Details / Undo; app-answered "start a 40 second timer", "open
  the shopping list", "open plate calculator", "open my program", "open my profile", "show my session history"; and
  "what should I do today?" with the coach down gets the app's own answer (today's session + "your plan and logging
  work as normal"). Every tour stop opens what it describes.
- Not reachable: offer alternatives tags, receipt View buttons, clarification card (need real coach payloads).
