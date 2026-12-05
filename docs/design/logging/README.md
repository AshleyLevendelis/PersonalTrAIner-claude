# Logging food, drinks and water yourself — design mock-ups (batch 1, 4 Dec 2026)

Design only, waiting on Ashley's approval. Drawn with the app's own stylesheet, rings and tab bar; every food figure is
the app's own food table. Not wired to anything. Rebuild: `vite build --config docs/design/logging/mock/vite.config.ts`,
serve `docs/design/logging/mock/.dist`, open `logging-mock.html?screen=<name>` at 390x844.

- `food-search.png` — the round + on Nutrition opens "Log food or a drink": search over foods the app can count, quick
  items, recent items, "It's not listed".
- `food-amount.png` — a food picked: amount in its own units (a banana, half, grams), which meal, the numbers, Log.
- `food-not-listed.png` — ask the coach to estimate it (his 15 Nov "estimate when asked"), or type its numbers.
- `food-logged.png` — the read-back line with Undo; the extra sits under its meal with a pencil (amount, meal, remove).
- `water.png` — any amount (150/250/330/500 ml chips, a box with ml / cups / glasses / fl oz), today's list with a
  remove on each, an Undo that puts back several, the daily target right there in litres and cups.
