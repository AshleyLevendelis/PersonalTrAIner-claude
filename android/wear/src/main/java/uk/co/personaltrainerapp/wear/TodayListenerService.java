package uk.co.personaltrainerapp.wear;

import com.google.android.gms.wearable.DataEvent;
import com.google.android.gms.wearable.DataEventBuffer;
import com.google.android.gms.wearable.DataMapItem;
import com.google.android.gms.wearable.WearableListenerService;

/** Keeps the phone's latest "today" on the watch (Protocol: /pt/today), even while the watch app is closed. */
public class TodayListenerService extends WearableListenerService {
    /** The phone's answer to a clock ping (WatchSync rule 1), sent straight back by its native side. */
    @Override
    public void onMessageReceived(com.google.android.gms.wearable.MessageEvent event) {
        if (PhoneLink.CLOCK_PONG_PATH.equals(event.getPath())) PhoneLink.onPong(this, new String(event.getData(), java.nio.charset.StandardCharsets.UTF_8));
    }

    @Override
    public void onDataChanged(DataEventBuffer events) {
        for (DataEvent e : events) {
            if (e.getType() != DataEvent.TYPE_CHANGED) continue;
            String path = e.getDataItem().getUri().getPath();
            boolean today = Protocol.TODAY_PATH.equals(path);
            // THE PHONE'S TIMER (his report, 1 Dec 2026): kept as sent; the screen works out where it is from its anchor.
            if (Protocol.TIMER_PATH.equals(path)) {
                PhoneLink.pingIfDue(this); // a timer is shown on the phone's clock: measured again if due
                String tj = DataMapItem.fromDataItem(e.getDataItem()).getDataMap().getString(Protocol.TODAY_KEY);
                if (tj != null) {
                    TodayStore.saveTimer(this, tj);
                    // JUST STARTED ON THE PHONE, the watch app closed (W-C 5): bring it up on the timer.
                    PhoneTimer.State t = TodayStore.readTimer(this);
                    if (!WorkoutService.appVisible && PhoneTimer.wake(t, PhoneLink.phoneNow(this), TodayStore.timerSeen(this))) TimerService.wake(this, t);
                    // The face and the buzzes follow the note with the app closed: rescheduled, or stopped (M2).
                    TimerService.resync();
                }
                continue;
            }
            if (!today && !Protocol.ACCOUNT_PATH.equals(path)) continue;
            String json = DataMapItem.fromDataItem(e.getDataItem()).getDataMap().getString(Protocol.TODAY_KEY);
            if (json == null) continue;
            if (Protocol.signedOut(json)) {
                // SIGNED OUT OR SWITCHED ON THE PHONE (his device check and the lead's review, 29 Nov 2026): the watch
                // keeps nothing of him, the plan, the week ahead and anything waiting to be sent included. A sign-out
                // older than a sign-in already heard keeps that person's own waiting events and running workout.
                boolean nobody = PhoneLink.onAccountNote(this, json);
                if (nobody && WorkoutService.LIVE.running) WorkoutService.end(this);
                TodayStore.clearAll(this);
                TimerService.resync(); // signed out: the old account's timer leaves the face (M2)
                continue;
            }
            if (!today) {
                PhoneLink.onAccountNote(this, json);
                // Signed in, with no timer note kept (a wipe or a fresh install): ask for the phone's (the lead's N5).
                if (!TodayStore.hasTimer(this)) PhoneLink.askTimer(this);
                continue;
            }
            TodayStore.save(this, json);
            // THE PHONE'S SAVED SETS AND ITS REST (10 Dec 2026, his sync report): the sets it names stop waiting here,
            // the rest it runs runs here to the same end.
            PhoneLink.afterToday(this, json);
            try {
                org.json.JSONObject rest = new org.json.JSONObject(json).optJSONObject("rest");
                WorkoutService.followPhoneRest(this, rest == null ? 0 : rest.optLong("endsAt", 0), rest == null ? 0 : rest.optLong("totalMs", 0));
            } catch (Exception ignored) { /* a today with no rest */ }
            // FINISHED ON THE PHONE (27 Nov 2026, the battery): today's weights session is done there, so the watch's
            // workout ends too, its calories sent first (MainActivity's End sends them the same way).
            if (WorkoutService.LIVE.running && "lift".equals(WorkoutService.LIVE.kind) && TodayStore.finishedToday(json)) WorkoutService.end(this);
        }
        // THE PHONE IS IN REACH (it just sent this): whatever waited on the watch goes now, not at the next event.
        PhoneLink.flush(this);
        PtTile.refresh(this); // the tiles follow a new session or timer (W-C 4)
        MainActivity.refreshIfOpen();
    }
}
