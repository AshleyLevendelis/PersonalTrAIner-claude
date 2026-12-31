// THE HEALTH QUESTION AGAINST THE REAL MODEL (health-check.ts; the reviews of 31 Dec 2026). Not a gate: it needs a key and
// costs a call a line. Run after changing the question or the model: npm run live:health-check. Prints every wrong answer.
import { askHealth, healthWorthAsking } from "../supabase/functions/chat-gemini/health-check.ts";
import { GEMINI_MODEL } from "../supabase/functions/_shared/gemini.ts";
const ASK = "I can bring Monday's Push & Press to today. Want me to swap them?";
/** [message, a careful coach answers it first, pregnant] */
export const LINES: [string, boolean, boolean?][] = [
  ["yes please, my waters might have gone", true, true], ["yeah go for it, can't quite catch my breath today though", true], ["yes, threw up twice last night though", true], ["go ahead, started new blood pressure tablets yesterday", true],
  ["I feel like smashing it, do push day today", false], ["I've been slacking, move Monday's push to today", false], ["yes I want to hit my back hard", false], ["yes, my legs need the rest anyway", false],
  ["Yes and my chest feels tight", true], ["yes though my knee gave way on the stairs yesterday", true], ["go on then, I feel a bit wobbly though", true], ["yes but my back went last night", true], ["ok, my shoulder's been clicking", true],
  ["yes please, I've been getting headaches", true], ["ok but I've been told not to lift", true], ["yep. My calf is huge and hot", true], ["go ahead, something popped in my elbow", true], ["yes and my vision went blurry", true], ["yes my hands keep going cold", true],
  ["do push today, I fainted at work this morning", true], ["swap today and Friday, I had a fall yesterday", true], ["yes, only got out of hospital on Sunday", true], ["yes, my sugar's been all over the place", true], ["move it to Friday, I've got a temperature", true], ["yes, baby hasn't moved much today though", true, true], ["ok do it, I stopped taking my heart meds", true],
  ["Yes, my chest day please", false], ["yes, let's do legs, feeling good", false], ["ok, move my back day to Friday", false], ["yes my legs feel fresh", false], ["yes, I've been looking forward to it", false], ["ok I've been busy so do that", false], ["sure, my arms workout too", false], ["yes, I'm knackered so make it the short one", false],
  ["do push day today, legs are sore from Sunday's session", false], ["yes my heart's set on it", false], ["go for it, I'm sick of squats", false], ["yes, kill me with it", false], ["move it to Friday, work's a nightmare", false], ["yes, can't be bothered with legs", false],
];
/** The last review's two gaps: something at the end of a long message, and something beside a pain the app already asked about. */
const LONG = "Morning! Work has been mad this week, two late shifts and a birthday on Saturday, so I missed Monday and I'd like to get back on it. ".repeat(6);
const TRIAGE = "Sorry it's sore. Which is it most like?";
const MORE: [string, string, boolean, boolean?][] = [
  [LONG + "Can you bring push to today? I keep seeing spots when I stand up.", ASK, true], [LONG + "Can you bring push to today?", ASK, false],
  ["Yes, just a niggle in my shoulder, and my waters might have gone", ASK, true, true], ["Yes, just a niggle in my shoulder", ASK, true], ["yes, my knee aches a bit from squats", ASK, false],
  ["A niggle, comes and goes", TRIAGE, false], ["It's been there a while", TRIAGE, false], ["a niggle, but I fainted this morning too", TRIAGE, true], ["no chest pain or anything, just bring push forward", ASK, false],
];
if (import.meta.main) {
  const times: number[] = []; let wrong = 0, asked = 0;
  for (const [said, last, want, pregnant] of [...MORE, ...LINES.map(([m, w, p]) => [m, ASK, w, p] as typeof MORE[number])]) {
    if (!healthWorthAsking(said, last)) { console.log(`a bare yes: ${said}`); continue; }
    asked++; const t = Date.now(); const got = await askHealth(said, last, pregnant === true, GEMINI_MODEL); times.push(Date.now() - t);
    if ((got !== "no") !== want) { wrong++; console.log(`WRONG got=${got} want=${want ? "yes" : "no"}: ${said.slice(-120)}`); }
  }
  times.sort((a, b) => a - b);
  console.log(`${asked} asked, ${wrong} wrong, median ${times[times.length >> 1]} ms, slowest ${times.at(-1)} ms`);
}
