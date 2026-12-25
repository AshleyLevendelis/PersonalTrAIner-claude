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
        // A workout the app was closed on is known here before anything is decided, and one long left open is over (23 Dec 2026).
        WorkoutService.endIdle(this);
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
                if (nobody && WorkoutService.LIVE.running) { WorkoutService.LIVE.endTold = true; WorkoutService.end(this); }
                if (nobody) WorkoutService.dayOver(this);
                TodayStore.clearAll(this);
                TimerService.resync(); // signed out: the old account's timer leaves the face (M2)
                continue;
            }
            if (!today) {
                // ANOTHER LOGIN THAN BEFORE (one person per phone, his ruling 21 Dec 2026): what the last one left waiting
                // is gone (onSignedInNote), and so is a today drawn for one of their profiles; the new login's own today,
                // if it already came, is kept.
                if (PhoneLink.onSignedInNote(this, json)) {
                    WorkoutService.discard(this);
                    String kept = TodayStore.rawToday(this);
                    if (kept != null && !Protocol.account(json).equals(WatchSync.stampOf(kept))) { TodayStore.clearAll(this); TimerService.resync(); }
                }
                // Signed in, with no timer note kept (a wipe or a fresh install): ask for the phone's (the lead's N5).
                if (!TodayStore.hasTimer(this)) PhoneLink.askTimer(this);
                continue;
            }
            TodayStore.save(this, json);
            // TODAY'S SESSION STARTED ON THE PHONE (his report 13 Dec 2026): a start already part of a workout here is
            // noted (ending the watch's never restarts it); a new one brings the watch up on the session, where the
            // screen starts its workout as of the phone's start (an open screen does it at once, refreshIfOpen).
            long phoneStart = TodayStore.phoneStarted(json);
            if (phoneStart > 0 && WorkoutService.LIVE.running && "lift".equals(WorkoutService.LIVE.kind)) TodayStore.followedStart(this, phoneStart);
            // Only a FRESH start wakes the watch (the lead's review of W8, item 5), never over a workout running or ended
            // unsaved here (item 1), and never without heart-rate permission (the screen would then start nothing).
            else if (!WorkoutService.appVisible && phoneStart != TodayStore.startWoken(this) && MainActivity.heartAllowed(this)
                    && WatchSync.phoneStartFollow(phoneStart, TodayStore.finishedToday(json), TodayStore.dateOf(json), TodayStore.today(),
                        WorkoutService.LIVE.running || WorkoutService.LIVE.unsaved, false, TodayStore.followedStart(this), PhoneLink.phoneNow(this)) == WatchSync.FOLLOW_AUTO) {
                TodayStore.startWoken(this, phoneStart);
                wakeForSession(this, json);
            }
            // THE PHONE'S SAVED SETS AND ITS REST (10 Dec 2026, his sync report): the sets it names stop waiting here,
            // the rest it runs runs here to the same end.
            PhoneLink.afterToday(this, json);
            try {
                org.json.JSONObject rest = new org.json.JSONObject(json).optJSONObject("rest");
                WorkoutService.followPhoneRest(this, rest == null ? 0 : rest.optLong("endsAt", 0), rest == null ? 0 : rest.optLong("totalMs", 0));
            } catch (Exception ignored) { /* a today with no rest */ }
            // FINISHED ON THE PHONE (27 Nov 2026, the battery): today's weights session is done there, so the watch's
            // workout ends too, its calories sent first (MainActivity's End sends them the same way).
            boolean over = TodayStore.finishedToday(json);
            if (!over && TodayStore.day().equals(TodayStore.dateOf(json))) WorkoutService.LIVE.heedFinish = true;
            if (over && WorkoutService.LIVE.heedFinish && WorkoutService.LIVE.running && "lift".equals(WorkoutService.LIVE.kind)) { WorkoutService.LIVE.endTold = true; WorkoutService.end(this); }
        }
        // AN EARLIER DAY'S WORKOUT THAT ENDED BY ITSELF is told to the phone now, whether or not the app is opened again.
        if (!TodayStore.today().equals(WorkoutService.LIVE.day)) { if (WorkoutService.LIVE.liftUnsent) WorkoutService.tellLiftEnd(this); }
        // THE PHONE IS IN REACH (it just sent this): whatever waited on the watch goes now, not at the next event.
        PhoneLink.flush(this);
        PtTile.refresh(this); // the tiles follow a new session or timer (W-C 4)
        MainActivity.refreshIfOpen();
    }

    /** A full-screen nudge that opens the watch app on today's session, once per phone start (as TimerService.wake). */
    static void wakeForSession(android.content.Context c, String json) {
        try {
            android.app.NotificationManager nm = c.getSystemService(android.app.NotificationManager.class);
            if (nm.getNotificationChannel(WAKE_CHANNEL) == null) nm.createNotificationChannel(new android.app.NotificationChannel(WAKE_CHANNEL, "Session started", android.app.NotificationManager.IMPORTANCE_HIGH));
            android.content.Intent i = new android.content.Intent(c, MainActivity.class).putExtra("open", "lift").addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
            android.app.PendingIntent open = android.app.PendingIntent.getActivity(c, 2, i, android.app.PendingIntent.FLAG_IMMUTABLE | android.app.PendingIntent.FLAG_UPDATE_CURRENT);
            String title = new org.json.JSONObject(json).optString("title", "");
            android.app.Notification n = new androidx.core.app.NotificationCompat.Builder(c, WAKE_CHANNEL)
                    .setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(title.isEmpty() ? "Session started" : title)
                    .setContentText("Started on your phone · tap to follow it here")
                    .setCategory(androidx.core.app.NotificationCompat.CATEGORY_WORKOUT)
                    .setPriority(androidx.core.app.NotificationCompat.PRIORITY_HIGH)
                    .setAutoCancel(true)
                    .setTimeoutAfter(60_000)
                    .setContentIntent(open)
                    .setFullScreenIntent(open, true)
                    .build();
            nm.notify(WAKE_ID, n);
        } catch (Exception e) {
            android.util.Log.w("PtToday", "session wake", e);
        }
    }

    static final String WAKE_CHANNEL = "pt_session_wake";
    static final int WAKE_ID = 4207;
}
