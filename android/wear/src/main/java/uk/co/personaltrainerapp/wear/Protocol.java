package uk.co.personaltrainerapp.wear;

/**
 * WHAT THE WATCH AND THE PHONE SAY TO EACH OTHER (27 Nov 2026). Two roads, both over the watch's own Bluetooth link:
 *
 *  - PHONE TO WATCH, a data item at /pt/today: today's session as the phone's Exercise tab draws it (name, each
 *    exercise's sets, reps, load and rest, how many sets are done) and his estimated maximum heart rate for the zones
 *    (absent when the phone shows no zone: a health condition, pregnancy, or no age). A data item is kept by Google's
 *    layer and reaches the watch whenever it next connects, so the watch has it even if the phone app is closed.
 *  - WATCH TO PHONE, a message at /pt/event per event, JSON with a unique "id" so the phone never applies one twice:
 *    "hr" (heart rate readings, [epoch ms, bpm] pairs), "cardio-start", "cardio-end", "set" (a set ticked on the
 *    watch). Unsent events wait on the watch (PhoneLink's outbox) until the phone takes them.
 *
 * The phone's copy of these names is src/lib/wear-protocol.ts; test:watch-app holds the two together.
 */
final class Protocol {
    private Protocol() {}
    static final String TODAY_PATH = "/pt/today";
    static final String EVENT_PATH = "/pt/event";
    static final String TODAY_KEY = "json";
    /** The phone's running timer (1 Dec 2026, his report): its anchor and plan, src/lib/watch-timer.ts; "off" ends it. */
    static final String TIMER_PATH = "/pt/timer";

    /**
     * SIGNED OUT ON THE PHONE (his device check, 29 Nov 2026: after signing out, the watch still held his whole week
     * ahead). The phone sends {"signedOut":true,"at":...} on the same road as today's session, so it reaches the watch
     * whenever it next connects. The phone's copy is watch-bridge.ts signedOutJson; test:watch-flow runs this rule.
     */
    static boolean signedOut(String json) {
        return json != null && json.replace(" ", "").contains("\"signedOut\":true");
    }

    /**
     * WHO IS SIGNED IN ON THE PHONE (the lead's review, 29 Nov 2026), on its own road so it never takes the place of the
     * plan: {"signedIn":true,"account":"<tag>","at":...}, or the signed-out note. The watch stamps every event with the
     * tag, and the phone takes only events stamped with the account signed in there now. The phone's copy is
     * watch-bridge.ts signedInJson.
     */
    static final String ACCOUNT_PATH = "/pt/account";

    private static final java.util.regex.Pattern ACCOUNT = java.util.regex.Pattern.compile("\"account\"\\s*:\\s*\"([0-9a-f]{1,64})\"");
    private static final java.util.regex.Pattern AT = java.util.regex.Pattern.compile("\"at\"\\s*:\\s*(\\d+)");

    /** The account a signed-in note names, or null. */
    static String account(String json) {
        if (json == null || signedOut(json) || !json.replace(" ", "").contains("\"signedIn\":true")) return null;
        java.util.regex.Matcher m = ACCOUNT.matcher(json);
        return m.find() ? m.group(1) : null;
    }

    private static final java.util.regex.Pattern OWNER = java.util.regex.Pattern.compile("\"owner\"\\s*:\\s*\"([0-9a-f]{1,64})\"");

    /**
     * The LOGIN a signed-in note names (one person per phone, his ruling 21 Dec 2026), or null (signed out, or an older
     * phone). A profile ("account") is one plan; one login can hold several.
     */
    static String owner(String json) {
        if (json == null || signedOut(json) || !json.replace(" ", "").contains("\"signedIn\":true")) return null;
        java.util.regex.Matcher m = OWNER.matcher(json);
        return m.find() ? m.group(1) : null;
    }

    /** When the phone wrote a note, ms; 0 when it says nothing. */
    static long at(String json) {
        java.util.regex.Matcher m = AT.matcher(json == null ? "" : json);
        return m.find() ? Long.parseLong(m.group(1)) : 0;
    }

    /** The watch's idea of who is signed in: the tag (null: nobody), and when the last of each note was written. */
    static final class Account {
        final String tag; final long inAt; final long outAt;
        Account(String tag, long inAt, long outAt) { this.tag = tag; this.inAt = inAt; this.outAt = outAt; }
    }

    /**
     * After a note, on either road. THE NEWER NOTE WINS: the two roads can reach the watch in either order after a
     * sign-out and a sign-in, so a sign-out written before the sign-in it arrives after changes nothing about who is
     * signed in.
     */
    static Account afterNote(Account s, String json) {
        long at = at(json);
        if (signedOut(json)) return at >= s.inAt ? new Account(null, s.inAt, Math.max(s.outAt, at)) : s;
        String tag = account(json);
        if (tag == null) return s;
        return at >= s.outAt ? new Account(tag, Math.max(s.inAt, at), s.outAt) : s;
    }

    /**
     * A TIMER COMMAND TOO OLD TO SEND (the lead's review M1): queued on the watch while the phone was out of reach, it
     * is dropped when the queue is sent if it was tapped over 10 s ago ON THE WATCH'S OWN CLOCK, so a Tabata tapped
     * twenty minutes ago never starts. The phone drops one that waited over 10 s after it arrived, on ITS clock. Neither
     * end compares the two clocks.
     */
    static final long TIMER_CMD_MAX_AGE_MS = 10_000;
    private static final java.util.regex.Pattern TIMER_CMD = java.util.regex.Pattern.compile("\"type\"\\s*:\\s*\"timer-cmd\"");

    static boolean staleTimerCmd(String json, long now) {
        if (json == null || !TIMER_CMD.matcher(json).find()) return false;
        java.util.regex.Matcher m = AT.matcher(json);
        return !m.find() || now - Long.parseLong(m.group(1)) > TIMER_CMD_MAX_AGE_MS;
    }

    private static final java.util.regex.Pattern CMD_START = java.util.regex.Pattern.compile("\"cmd\"\\s*:\\s*\"start\"");

    /** A Start, as against a Pause, Resume, Reset or Lap: the drop is said in its own words (the lead's follow-up b). */
    static boolean isTimerStart(String json) { return json != null && CMD_START.matcher(json).find(); }
}
