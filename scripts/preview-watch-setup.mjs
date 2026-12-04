// A PREVIEW of the watch's round timer setup screen, drawn by RoundSetup.java's own drawing (test:watch-flow runs it
// with the JDK into an SVG), rendered to a PNG beside his chosen design for comparison. Not a watch screenshot: the
// real watch build on his PC is the proof.
import { execFileSync } from 'child_process'
import { chromium } from 'playwright-core'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
const svg = join(mkdtempSync(join(tmpdir(), 'watch-setup-')), 'setup.svg')
execFileSync('npx', ['tsx', 'scripts/test-watch-flow.ts'], { stdio: 'ignore', env: { ...process.env, WATCH_SETUP_SVG: svg } })
const out = 'docs/design/watch/round-timer-setup-preview-2026-12-04.png'
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium' })
const p = await b.newPage({ viewport: { width: 480, height: 480 }, deviceScaleFactor: 2 })
await p.goto('file://' + svg)
await p.waitForTimeout(500)
await p.screenshot({ path: out })
await b.close()
console.log(`wrote ${out}`)
