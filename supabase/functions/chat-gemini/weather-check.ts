// ---------------------------------------------------------------------------
// THE COACH CANNOT SEE THE WEATHER (T1's live run, 6 Dec 2026): "what's the weather tomorrow" got "It's a cool 9°C in
// Leeds tomorrow with light rain expected". No forecast, temperature or rain reaches the coach: the app sends none. So a
// reply that states the weather as fact is sent back once with that told plainly, and its last resort drops the weather
// sentences and says the coach can't see it. The rule is in the rulebook too (§1e); this is the part code can see.
//
// Not flagged: a sentence that says it can't see the weather, or a question ("what's it like out?"); weather HE stated
// this turn ("it's pouring, should I still run?" answered with "in the rain..."); an ordinary word in another sense
// (a "warm-up", "warm" muscles, a "cold" shower) carries no claim. Zero imports.
// ---------------------------------------------------------------------------

/** A temperature written as one ("9°C", "15 degrees C"); a bare "45 degrees" is an angle, never a temperature. */
const TEMPERATURE = /\b\d{1,3}\s*°\s*[CF]\b|\b\d{1,3}\s*degrees?\s+(?:celsius|centigrade|fahrenheit|C|F)\b/i
/** Weather itself, as a forecast states it ("shower", "mild" and "icy" are left out: a shower after training and a mild
 *  ache are not weather). */
const WEATHER = /\b(?:forecast|rain(?:y|ing|fall)?|drizzl\w*|sunny|sunshine|snow(?:y|ing)?|sleet|hail|overcast|cloudy|windy|gusts?|storm(?:s|y)?|thunder\w*|heatwave|frost(?:y)?|humid(?:ity)?|chilly|scorcher|clear skies)\b/i
/** When: a forecast is always about a time. */
const WHEN = /\b(?:tomorrow|today|tonight|this (?:morning|afternoon|evening|weekend|week)|later|expected|will be|going to be|set to|outside|out there|in [A-Z][a-z]+)\b/
const CANNOT = /\b(?:can'?t|cannot|don'?t|do not|no way to|not able to|unable to)\b[^.?!]{0,40}\b(?:see|check|know|tell|access|get)\b[^.?!]{0,30}\b(?:weather|forecast)\b|\b(?:weather|forecast)\b[^.?!]{0,30}\b(?:isn'?t|is not|aren'?t)\b[^.?!]{0,20}\b(?:something I|available|shared)\b/i

function sentences(text: string): string[] {
  return (text ?? '').split(/(?<=[.!?])\s+|\n+/).map(s => s.trim()).filter(Boolean)
}

/** The first sentence that states the weather as fact (a temperature, or weather with a when), or null. */
export function weatherClaim(reply: string, userMessage: string | null | undefined): string | null {
  const said = userMessage ?? ''
  for (const s of sentences(reply)) {
    if (s.endsWith('?') || CANNOT.test(s)) continue
    if (TEMPERATURE.test(s) && !TEMPERATURE.test(said)) return s
    const w = s.match(WEATHER)
    if (w && WHEN.test(s) && !new RegExp(`\\b${w[0]}`, 'i').test(said)) return s
  }
  return null
}

export const WEATHER_NUDGE = "(System: you stated the weather as a fact, but you cannot see the weather: the app sends you no forecast, temperature or rain. Reply again: say plainly that you can't see the weather from here, and answer the rest of what they asked. Never give a forecast or a temperature.)"

/** The last resort: the reply without its weather sentences, and the plain line. */
export function weatherFloor(reply: string, userMessage: string | null | undefined): string {
  const kept = sentences(reply).filter(s => weatherClaim(s, userMessage) === null).join(' ').trim()
  const line = "I can't see the weather from here, so check a forecast before you head out."
  return kept ? `${line}\n\n${kept}` : line
}
