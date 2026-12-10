package uk.co.personaltrainerapp;

import com.google.android.gms.wearable.MessageEvent;
import com.google.android.gms.wearable.Wearable;
import com.google.android.gms.wearable.WearableListenerService;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;

/**
 * The watch's events (path /pt/event) arrive here, app open or not, and wait in WatchInbox for the app.
 *
 * THE CLOCK PING (10 Dec 2026, his sync report; android/wear WatchSync rule 1): answered at once, here, with this
 * phone's clock, so the watch can measure the difference between the two by a round trip. Answered natively because
 * the app's web side sleeps with the phone in a pocket, and a late answer would read as a clock difference.
 */
public class PhoneWatchListenerService extends WearableListenerService {
    static final String CLOCK_PING_PATH = "/pt/clock-ping";
    static final String CLOCK_PONG_PATH = "/pt/clock-pong";

    @Override
    public void onMessageReceived(MessageEvent event) {
        if (CLOCK_PING_PATH.equals(event.getPath())) {
            long t1 = System.currentTimeMillis();
            try {
                long t0 = new JSONObject(new String(event.getData(), StandardCharsets.UTF_8)).getLong("t0");
                byte[] pong = new JSONObject().put("t0", t0).put("t1", t1).toString().getBytes(StandardCharsets.UTF_8);
                Wearable.getMessageClient(this).sendMessage(event.getSourceNodeId(), CLOCK_PONG_PATH, pong);
            } catch (Exception ignored) { /* not a ping we can read: the watch asks again */ }
            return;
        }
        if (!"/pt/event".equals(event.getPath())) return;
        WatchInbox.add(this, new String(event.getData(), StandardCharsets.UTF_8));
        WatchBridgePlugin.somethingWaiting();
    }
}
