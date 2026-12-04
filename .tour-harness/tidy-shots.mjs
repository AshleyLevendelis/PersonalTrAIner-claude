// Photographs every tidy-up mock-up (tidy-mock.tsx) at 390x844 into docs/design/tidy/. Pictures, not checks.
import { startDriver } from './driver-kit.mjs'
import { copyFileSync, mkdirSync, rmSync } from 'node:fs'
const d = await startDriver({ port: 9431, page: 'tidy-mock.html', name: 'tidy-shots', timeoutMs: 120_000 })
const out = new URL('../docs/design/tidy/', import.meta.url)
mkdirSync(out, { recursive: true })
const views = ['profile', 'profile&scroll=760|profile-2', 'profile&scroll=1600|profile-3', 'watch-sheet', 'web-phone-watch', 'home-watch-card', 'tour-list', 'tour-grocery',
  'tour-start', 'home-tiles', 'memory', 'past-weigh-in', 'data-footer', 'small-copy', 'chat-start']
for (const v of views) {
  const [q, name = v] = v.split('|')
  await d.go(`&m=${q}`)
  await d.wait(1100)
  await d.shoot(`tidy-${name}`)
  const src = new URL(`./tidy-${name}.png`, import.meta.url)
  copyFileSync(src, new URL(`${name}.png`, out)); rmSync(src)
}
await d.finish('mock-ups written')
